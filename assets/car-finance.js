/* =========================================================
   차량 할부 vs 리스 vs 장기렌트 총비용 비교기 (car-finance.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.carFinanceCalc 하나로만 합니다.
   할부 구입·리스·장기렌트의 총 지출, 만기 후 자산가치를 뺀
   순비용, 월 실질 부담액을 세 방식 나란히 비교합니다.
   개인/사업자 구분에 따라 업무용 승용차 감가상각 800만 원
   한도·관련비용 1,500만 원·부가세 불매입세액 공제 안내를 붙입니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function setMoney(id, v) { if ($(id)) $(id).value = UI.won(v); }
  function radioEl(prefix, value) { return document.getElementById(prefix + value); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var TERM_VALUES = ['36', '48', '60'];

  /* ---------- 입력 읽기 ---------- */
  function readTerm() {
    for (var i = 0; i < TERM_VALUES.length; i++) {
      var el = radioEl('cf-term-', TERM_VALUES[i]);
      if (el && el.checked) return TERM_VALUES[i];
    }
    return '48';
  }

  function readUser() {
    return isChecked('cf-user-business') ? 'business' : 'personal';
  }

  function readInput() {
    return {
      price: val('cf-price'),
      downPayment: val('cf-down'),
      deposit: val('cf-deposit'),
      termMonths: readTerm(),
      ratePct: val('cf-rate'),
      leaseMonthly: val('cf-lease'),
      rentMonthly: val('cf-rent'),
      insuranceAnnual: val('cf-ins'),
      resaleValue: val('cf-resale'),
      acqTax: val('cf-acq'),
      userType: readUser()
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      price: String(val('cf-price')),
      down: String(val('cf-down')),
      deposit: String(val('cf-deposit')),
      term: readTerm(),
      rate: String(val('cf-rate')),
      lease: String(val('cf-lease')),
      rent: String(val('cf-rent')),
      ins: String(val('cf-ins')),
      resale: String(val('cf-resale')),
      acq: String(val('cf-acq')),
      user: readUser()
    };
  }

  function applyParams(q) {
    var applied = false;
    var money = [['price', 'cf-price'], ['down', 'cf-down'], ['deposit', 'cf-deposit'],
      ['lease', 'cf-lease'], ['rent', 'cf-rent'], ['ins', 'cf-ins'],
      ['resale', 'cf-resale'], ['acq', 'cf-acq']];
    for (var i = 0; i < money.length; i++) {
      var key = money[i][0], id = money[i][1];
      if (q[key] != null && q[key] !== '' && $(id)) {
        var n = UI.parse(q[key]);
        if (n >= 0) { setMoney(id, n); applied = true; }
      }
    }
    if (q.rate != null && q.rate !== '' && $('cf-rate')) {
      var r = UI.parse(q.rate);
      if (r >= 0) { $('cf-rate').value = String(Math.min(r, 30)); applied = true; }
    }
    if (q.term === '36' || q.term === '48' || q.term === '60') {
      for (var t = 0; t < TERM_VALUES.length; t++) {
        var tr = radioEl('cf-term-', TERM_VALUES[t]);
        if (tr) tr.checked = (TERM_VALUES[t] === q.term);
      }
      applied = true;
    }
    if (q.user === 'personal' || q.user === 'business') {
      var users = ['personal', 'business'];
      for (var u = 0; u < users.length; u++) {
        var ur = radioEl('cf-user-', users[u]);
        if (ur) ur.checked = (users[u] === q.user);
      }
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    return {
      price: String(val('cf-price')),
      rate: String(val('cf-rate')),
      term: readTerm(),
      loan: String(Math.max(0, val('cf-price') - val('cf-down')))
    };
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function signedWon(n) {
    if (n > 0) return '+ ' + UI.won(n) + '원';
    if (n < 0) return '− ' + UI.won(Math.abs(n)) + '원';
    return '0원';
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
    var el = $('out-cf-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) el.classList.add('badge--safe');
    }
    el.textContent = (r && r.valid) ? r.verdict : '—';
  }

  /* ---------- 표 그리기 ---------- */
  function compareRows(r) {
    var rows = [];
    for (var i = 0; i < r.methods.length; i++) {
      var m = r.methods[i];
      var cls = m.isBest ? ' class="is-highlight"' : '';
      var refundText;
      if (m.key === 'installment') {
        refundText = m.assetValue > 0 ? '잔존가치 ' + UI.won(m.assetValue) + '원' : '없음 (내 차)';
      } else {
        refundText = m.depositRefund > 0 ? '보증금 반환 ' + UI.won(m.depositRefund) + '원' : '없음 (차량 반환)';
      }
      rows.push(
        '<tr' + cls + '>' +
        '<td>' + UI.escape(m.label) + (m.isBest ? ' <span style="color:var(--muted);font-size:.78rem">(최저)</span>' : '') + '</td>' +
        '<td>' + UI.escape(m.upfrontLabel + ' ' + wonText(m.upfront)) + '<br><span style="color:var(--muted);font-size:.82rem">월 ' + UI.escape(wonText(m.monthlyPayment)) + '</span></td>' +
        '<td>' + UI.escape(wonText(m.totalOutflow)) + '</td>' +
        '<td>' + UI.escape(refundText) + '</td>' +
        '<td>' + UI.escape(wonText(m.netCost)) + '</td>' +
        '<td>' + UI.escape(wonText(m.monthlyBurden)) + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  function businessRows(b) {
    var rows = [];
    for (var i = 0; i < b.rows.length; i++) {
      var x = b.rows[i];
      rows.push(
        '<tr>' +
        '<td>' + UI.escape(x.label) + '</td>' +
        '<td>' + UI.escape(x.depBasisLabel) + '</td>' +
        '<td>' + UI.escape(wonText(x.depBase)) + '</td>' +
        '<td>' + UI.escape(wonText(x.depRecognized)) + (x.depCarry > 0 ? '<br><span style="color:var(--muted);font-size:.82rem">이월 ' + UI.escape(wonText(x.depCarry)) + '</span>' : ' <span style="color:var(--muted);font-size:.82rem">(이월 없음)</span>') + '</td>' +
        '<td>' + UI.escape(wonText(x.annualRecognized)) + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  function gapText(r) {
    return '최고 ' + r.worstLabel + ' − 최저 ' + r.bestLabel + ' = ' + wonText(r.gap) + ' (' + UI.pct(r.gapPct, 1) + ')';
  }

  function summaryText(r) {
    if (!r || !r.valid) {
      return '차량가와 조건을 입력하면 할부·리스·장기렌트의 총 지출과 만기 자산가치를 뺀 순비용을 비교합니다.';
    }
    var byKey = {};
    for (var i = 0; i < r.methods.length; i++) byKey[r.methods[i].key] = r.methods[i];
    var inst = byKey.installment, lease = byKey.lease, rent = byKey.rent;
    var s = '차량가 ' + wonText(r.price) + ', ' + r.termMonths + '개월 기준으로 ' +
      '할부 구입은 선수금 ' + wonText(r.downPayment) + ' + 월 ' + wonText(inst.monthlyPayment) + ' × ' + r.termMonths +
      '개월 + 취득세·등록비 ' + wonText(r.acqTax) + ' + 보험·자동차세 ' + wonText(r.insuranceTotal) +
      ' = 총 지출 ' + wonText(inst.totalOutflow) + ', 만기 잔존가치 ' + wonText(inst.assetValue) + '을 빼면 순비용 ' + wonText(inst.netCost) + '입니다. ';
    s += '리스는 월 ' + wonText(r.leaseMonthly) + ' × ' + r.termMonths + '개월 + 보험·자동차세 ' + wonText(r.insuranceTotal) +
      '(보증금 ' + wonText(r.deposit) + '은 만기 반환)으로 순비용 ' + wonText(lease.netCost) + ', ';
    s += '장기렌트는 월 ' + wonText(r.rentMonthly) + ' × ' + r.termMonths + '개월 + 보험·자동차세 ' + wonText(r.insuranceTotal) + '으로 순비용 ' + wonText(rent.netCost) + '입니다. ';
    s += '세 방식 중 ' + r.bestLabel + '가 순비용 ' + wonText(r.bestNetCost) + '(월 실질 부담 ' + wonText(r.bestMonthlyBurden) + ')으로 가장 유리하고, ' + gapText(r) + ' 차이입니다. ';
    if (r.businessMode) s += '사업자 모드 기준 업무용 승용차 감가상각비(상당액)는 연 800만 원, 운행기록 없을 때 관련비용은 연 1,500만 원까지 경비로 인정됩니다.';
    return s;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var byKey = {};
    for (var i = 0; i < r.methods.length; i++) byKey[r.methods[i].key] = r.methods[i];
    var inst = byKey.installment, lease = byKey.lease, rent = byKey.rent;
    var cond = '차량가 ' + wonText(r.price) + ' · ' + r.termMonths + '개월 · 할부금리 ' + r.ratePct + '%' +
      ' · 선수금 ' + wonText(r.downPayment) + ' · 보증금 ' + wonText(r.deposit) +
      ' · 보험·자동차세 연 ' + wonText(r.insuranceAnnual) + ' · 잔존가치 ' + wonText(r.resaleValue) +
      ' · ' + (r.businessMode ? '사업자' : '개인');

    lastSummary =
      '[세후지갑 차량 할부 vs 리스 vs 장기렌트 비교]\n' +
      '조건: ' + cond + '\n' +
      '· 할부 구입: 순비용 ' + wonText(inst.netCost) + ' (총 지출 ' + wonText(inst.totalOutflow) + ' − 잔존가치 ' + wonText(inst.assetValue) + ', 월 실질 ' + wonText(inst.monthlyBurden) + ')\n' +
      '· 리스: 순비용 ' + wonText(lease.netCost) + ' (월 ' + wonText(r.leaseMonthly) + ' × ' + r.termMonths + '개월 + 보험·세금, 보증금 ' + wonText(r.deposit) + ' 반환)\n' +
      '· 장기렌트: 순비용 ' + wonText(rent.netCost) + ' (월 ' + wonText(r.rentMonthly) + ' × ' + r.termMonths + '개월 + 보험·세금, 보증금 ' + wonText(r.deposit) + ' 반환)\n' +
      '· 가장 유리: ' + r.bestLabel + ' (순비용 ' + wonText(r.bestNetCost) + ' · 월 실질 부담 ' + wonText(r.bestMonthlyBurden) + ')\n' +
      '· 최고 대비 차이: ' + wonText(r.gap) + ' (' + UI.pct(r.gapPct, 1) + ')' +
      (r.businessMode ? '\n· 사업자 모드: 감가상각비(상당액) 연 800만 원 한도 · 운행기록 없으면 관련비용 연 1,500만 원 한도 · 승용차 부가세 매입세액 불공제' : '');

    lastCard = {
      title: '차량 할부 vs 리스 vs 장기렌트',
      subtitle: cond,
      headline: {
        label: '가장 유리한 방식 · 순비용',
        value: r.bestLabel + ' ' + wonText(r.bestNetCost),
        sub: '월 실질 부담 ' + wonText(r.bestMonthlyBurden) + ' · 최고 ' + r.worstLabel + ' 대비 ' + wonText(r.gap) + ' 차이'
      },
      rows: [
        { label: '할부 구입 순비용', value: wonText(inst.netCost) + ' (월 ' + wonText(inst.monthlyBurden) + ')' },
        { label: '리스 순비용', value: wonText(lease.netCost) + ' (월 ' + wonText(lease.monthlyBurden) + ')' },
        { label: '장기렌트 순비용', value: wonText(rent.netCost) + ' (월 ' + wonText(rent.monthlyBurden) + ')' },
        { label: '할부 월 납입금 · 총 이자', value: wonText(inst.monthlyPayment) + ' · ' + wonText(inst.interest) },
        { label: '할부 취득세·등록비', value: wonText(r.acqTax) },
        { label: '기간 보험·자동차세', value: wonText(r.insuranceTotal) },
        { label: '만기 자산가치(할부 잔존가치)', value: wonText(r.resaleValue) },
        { label: '이용자 구분', value: r.businessMode ? '사업자 (업무용 승용차)' : '개인' }
      ],
      notes: [
        '할부는 원리금균등 상환으로 계산했고, 리스·장기렌트 월 납입금은 입력한 금액을 그대로 사용했습니다. 만기 차량은 반환하므로 잔존가치를 빼지 않았습니다.',
        '취득세·등록비는 할부 구입에만 더했습니다. 리스·렌트 월 납입금에 보험료·자동차세가 포함돼 있으면 보험·자동차세를 0으로 두세요.',
        '사업자 모드는 업무사용 100%·운행기록 작성·업무전용자동차보험 가입을 가정한 참고값입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    var r = Calc.carFinanceCalc(readInput());
    last = r;
    setBadge(r);

    var bizWrap = $('cf-business-wrap');
    if (!r.valid) {
      UI.text('out-cf-hero', '—');
      UI.text('out-cf-hero-label', '가장 유리한 방식 · 순비용');
      UI.text('out-cf-hero-sub', '차량가와 조건을 입력하면 할부·리스·장기렌트의 순비용을 비교합니다.');
      ['out-cf-best', 'out-cf-best-monthly', 'out-cf-gap', 'out-cf-ins-total', 'out-cf-acq',
        'out-cf-installment-interest', 'out-cf-term'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('cf-summary', summaryText(r));
      UI.html('cf-compare-body', '');
      UI.html('cf-business-body', '');
      if (bizWrap) bizWrap.hidden = true;
      listWarnings('cf-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-cf-hero-label', '가장 유리한 방식 · 순비용 (' + r.bestLabel + ')');
    UI.text('out-cf-hero', wonText(r.bestNetCost));
    UI.text('out-cf-hero-sub', r.bestLabel + ' · 월 실질 부담 ' + wonText(r.bestMonthlyBurden) +
      ' · ' + gapText(r));
    UI.text('out-cf-best', r.bestLabel);
    UI.text('out-cf-best-monthly', wonText(r.bestMonthlyBurden));
    UI.text('out-cf-gap', wonText(r.gap) + ' (' + UI.pct(r.gapPct, 1) + ')');
    UI.text('out-cf-ins-total', wonText(r.insuranceTotal));
    UI.text('out-cf-acq', wonText(r.acqTax));
    UI.text('out-cf-installment-interest', wonText(r.installmentInterest));
    UI.text('out-cf-term', r.termMonths + '개월');
    UI.text('cf-summary', summaryText(r));
    UI.html('cf-compare-body', compareRows(r));
    listWarnings('cf-warning', r.warnings);

    if (bizWrap) {
      if (r.businessMode && r.business) {
        bizWrap.hidden = false;
        UI.html('cf-business-body', businessRows(r.business));
      } else {
        bizWrap.hidden = true;
        UI.html('cf-business-body', '');
      }
    }

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('cf-form')) return;

    ['cf-price', 'cf-down', 'cf-deposit', 'cf-lease', 'cf-rent', 'cf-ins', 'cf-resale', 'cf-acq'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    UI.bindDecimalInput($('cf-rate'), render);

    var form = $('cf-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'car-finance.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-car-finance-' + SHARE.stamp() + '.png'; },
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
