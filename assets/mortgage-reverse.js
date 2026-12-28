/* =========================================================
   월 상환액 기준 대출 한도 역산기 (mortgage-reverse.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.mortgageReverseCalc 하나로만 합니다.
   매달 갚을 수 있는 금액·금리·기간·상환 방식 → 빌릴 수 있는 최대 대출 원금,
   총이자·총상환액, 상환 방식 비교, DSR 기준별 필요 연봉(안전 권장·40%·50%·
   스트레스 DSR), 금리 변동별 한도, 연도별 스케줄, 결과 카드·공유.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastInput = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentMethod() {
    return isChecked('mr-m-equal-principal') ? 'equalPrincipal' : 'equalPayment';
  }

  function readInput() {
    return {
      monthly: val('mr-monthly'),
      ratePct: val('mr-rate'),
      years: val('mr-years'),
      method: currentMethod()
    };
  }

  function contextParams() {
    return {
      monthly: String(val('mr-monthly')),
      rate: String(val('mr-rate')),
      years: String(val('mr-years')),
      method: currentMethod()
    };
  }

  var METHOD_KEYS = ['equalPayment', 'equalPrincipal'];
  var METHOD_RADIOS = ['mr-m-equal-payment', 'mr-m-equal-principal'];

  function applyParams(q) {
    var applied = false;
    if (q.monthly != null && q.monthly !== '') {
      var v = UI.parse(q.monthly);
      if (v >= 0 && $('mr-monthly')) { $('mr-monthly').value = UI.won(v); applied = true; }
    }
    if (q.rate != null && q.rate !== '') {
      var v2 = UI.parse(q.rate);
      if (v2 >= 0 && v2 <= 30 && $('mr-rate')) { $('mr-rate').value = String(v2); applied = true; }
    }
    if (q.years != null && q.years !== '') {
      var v3 = Math.round(UI.parse(q.years));
      if (v3 >= 1 && v3 <= 50 && $('mr-years')) { $('mr-years').value = String(v3); applied = true; }
    }
    if (q.method != null && METHOD_KEYS.indexOf(String(q.method)) >= 0) {
      var target = 'mr-m-' + String(q.method).replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); });
      for (var i = 0; i < METHOD_RADIOS.length; i++) {
        var el = $(METHOD_RADIOS[i]);
        if (el) el.checked = (METHOD_RADIOS[i] === target);
      }
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    var input = readInput();
    if (input.monthly > 0) out.monthly = String(input.monthly);
    out.rate = String(input.ratePct);
    out.years = String(input.years);
    out.months = String(Math.round(input.years || 0) * 12);
    out.method = input.method;
    if (last && last.valid) {
      out.limit = String(last.maxPrincipal);
      out.income = String(last.requiredIncome40);
      out.monthlyPayment = String(last.firstPayment);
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

  function setVerdictBadge(r) {
    var el = $('out-mr-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.verdictKey === 'equalPayment') el.classList.add('badge--safe');
        else if (r.verdictKey === 'equal') el.classList.add('badge--warn');
        else el.classList.add('badge--safe');
      }
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function buildNote(r) {
    var parts = [];
    parts.push('매달 ' + wonText(r.monthly) + '을 연 ' + pctText(r.ratePct) + '·' + r.years + '년 ' + r.methodLabel + '으로 갚는다고 가정하면 빌릴 수 있는 최대 대출 원금은 ' + wonText(r.maxPrincipal) + '입니다(만원 단위 내림).');
    parts.push('이 원금의 총 이자는 ' + wonText(r.totalInterest) + ', 총 상환액은 ' + wonText(r.totalPayment) + '이고 첫 달 상환액은 ' + wonText(r.firstPayment) + '입니다.');
    if (r.method === 'equalPrincipal') {
      parts.push('원금균등은 첫 달 상환액이 가장 커서 그 금액이 월 상환액 한도에 닿도록 맞췄고, 이후 매달 상환액이 줄어듭니다.');
    }
    parts.push('첫 12개월 상환액 ' + wonText(r.annualPayment) + '을 기준으로 하면 DSR 40%(은행권 주담대) 필요 연봉은 ' + wonText(r.requiredIncome40) + ', DSR 30% 이내 안전 권장 연봉은 ' + wonText(r.safeIncome) + '입니다.');
    parts.push('스트레스 DSR(수도권 변동금리 +' + pctText(r.stressRatePct - r.ratePct, 2).replace('%', '') + 'p, 심사 금리 ' + pctText(r.stressRatePct) + ') 40% 기준 필요 연봉은 ' + wonText(r.stressIncome40) + '입니다.');
    return parts.join(' ');
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '월 상환액 ' + wonText(r.monthly) + ' · 연 ' + pctText(r.ratePct) + ' · ' + r.years + '년 · ' + r.methodLabel;

    lastSummary =
      '[세후지갑 월 상환액 기준 대출 한도 역산]\n' +
      '조건: ' + cond + '\n' +
      '· 최대 대출 원금(한도): ' + wonText(r.maxPrincipal) + '\n' +
      '· 월 상환액(첫 달): ' + wonText(r.firstPayment) + '\n' +
      '· 총 이자: ' + wonText(r.totalInterest) + ' · 총 상환액: ' + wonText(r.totalPayment) + '\n' +
      '· 필요 연봉 (DSR 40% 은행권): ' + wonText(r.requiredIncome40) + '\n' +
      '· 안전 권장 연봉 (DSR 30% 이내): ' + wonText(r.safeIncome) + '\n' +
      '· 필요 연봉 (DSR 50% 2금융권): ' + wonText(r.requiredIncome50) + '\n' +
      '· 스트레스 DSR 40% 필요 연봉(' + pctText(r.stressRatePct) + '): ' + wonText(r.stressIncome40);

    lastCard = {
      title: '월 상환액 기준 대출 한도 역산',
      subtitle: cond,
      headline: {
        label: '최대 대출 원금(한도)',
        value: wonText(r.maxPrincipal),
        sub: '총 이자 ' + wonText(r.totalInterest) + ' · 필요 연봉(DSR 40%) ' + wonText(r.requiredIncome40)
      },
      rows: [
        { label: '월 상환액 (첫 달)', value: wonText(r.firstPayment) },
        { label: '총 이자', value: wonText(r.totalInterest) },
        { label: '총 상환액', value: wonText(r.totalPayment) },
        { label: '필요 연봉 (DSR 40% 은행권)', value: wonText(r.requiredIncome40) },
        { label: '안전 권장 연봉 (DSR 30% 이내)', value: wonText(r.safeIncome) },
        { label: '필요 연봉 (DSR 50% 2금융권)', value: wonText(r.requiredIncome50) },
        { label: '스트레스 DSR 40% 필요 연봉', value: wonText(r.stressIncome40) }
      ],
      notes: [
        '입력한 월 상환액을 넘지 않도록 최대 대출 원금은 만원 단위로 내림했습니다.',
        'DSR 기준 연봉은 기존 대출이 없는 경우이며, 스트레스 DSR은 2026년 하반기 수도권 변동금리 기준(+3.0%p)입니다. 실제 한도는 LTV·DTI와 금융기관 심사에 따라 달라집니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 표 ---------- */
  function compareBodyHtml(r) {
    var keys = ['equalPayment', 'equalPrincipal'];
    var html = [];
    for (var i = 0; i < keys.length; i++) {
      var m = r.methods[keys[i]];
      var cls = keys[i] === r.method ? ' class="is-highlight"' : '';
      html.push('<tr' + cls + '><td>' + UI.escape(m.label) + (keys[i] === r.method ? ' (선택)' : '') + '</td><td>' + UI.escape(wonText(m.maxPrincipal)) +
        '</td><td>' + UI.escape(wonText(m.firstPayment)) + '</td><td>' + UI.escape(wonText(m.totalInterest)) +
        '</td><td>' + UI.escape(wonText(m.totalPayment)) + '</td><td>' + UI.escape(wonText(m.requiredIncome40)) + '</td><td>' + UI.escape(wonText(m.safeIncome)) + '</td></tr>');
    }
    return html.join('');
  }

  function dsrBodyHtml(r) {
    function row(label, annual, income) {
      var monthly = Math.round(income / 12);
      return '<tr><td>' + UI.escape(label) + '</td><td>' + UI.escape(wonText(annual)) + '</td><td>' + UI.escape(wonText(income)) + '</td><td>' + UI.escape(wonText(monthly)) + '</td></tr>';
    }
    var html = [];
    html.push(row('안전 권장 · DSR 30% 이내', r.annualPayment, r.safeIncome));
    html.push(row('은행권 주담대 · DSR 40% 한도', r.annualPayment, r.requiredIncome40));
    html.push(row('2금융권 · DSR 50% 한도', r.annualPayment, r.requiredIncome50));
    html.push(row('스트레스 DSR 40% (수도권 변동 +3.0%p → ' + pctText(r.stressRatePct) + ')', r.stressAnnualPayment, r.stressIncome40));
    return html.join('');
  }

  function rateBodyHtml(r) {
    var html = [];
    for (var i = 0; i < r.rateScenarios.length; i++) {
      var s = r.rateScenarios[i];
      var label = s.isCurrent ? pctText(s.ratePct) + ' (현재)' : (s.deltaPct > 0 ? '+' : '-') + pctText(Math.abs(s.deltaPct), 1) + 'p → ' + pctText(s.ratePct);
      var diff = s.diff === 0 ? '—' : signedWon(s.diff);
      html.push('<tr' + (s.isCurrent ? ' class="is-highlight"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(wonText(s.maxPrincipal)) + '</td><td>' + UI.escape(diff) + '</td></tr>');
    }
    return html.join('');
  }

  function yearlyBodyHtml(r) {
    var rows = r.yearly || [];
    var html = [];
    for (var i = 0; i < rows.length; i++) {
      var y = rows[i];
      html.push('<tr><td>' + y.year + '년차</td><td>' + UI.escape(wonText(y.payment)) + '</td><td>' + UI.escape(wonText(y.principal)) + '</td><td>' + UI.escape(wonText(y.interest)) + '</td><td>' + UI.escape(wonText(y.balance)) + '</td></tr>');
    }
    return html.join('');
  }

  function render() {
    var input = readInput();
    var r = Calc.mortgageReverseCalc(input);
    last = r;
    lastInput = input;

    setVerdictBadge(r);

    if (!r.valid) {
      UI.text('out-mr-hero', '—');
      UI.text('out-mr-hero-sub', '매달 갚을 수 있는 금액을 입력하면 빌릴 수 있는 최대 대출 원금과 필요 연봉을 계산합니다.');
      ['out-mr-monthly', 'out-mr-total-interest', 'out-mr-total-payment', 'out-mr-ratio', 'out-mr-income40', 'out-mr-income50', 'out-mr-safe', 'out-mr-stress'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('mr-compare-body', '');
      UI.html('mr-dsr-body', '');
      UI.html('mr-rate-body', '');
      UI.html('mr-yearly-body', '');
      UI.text('mr-summary', '매달 갚을 수 있는 금액과 금리·기간·상환 방식을 넣으면 거꾸로 빌릴 수 있는 최대 대출 원금과 DSR 기준 필요 연봉을 보여줍니다.');
      listWarnings('mr-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-mr-hero', wonText(r.maxPrincipal));
    UI.text('out-mr-hero-sub', '연 ' + pctText(r.ratePct) + ' · ' + r.years + '년 · ' + r.methodLabel + ' · 월 ' + wonText(r.monthly) + ' 기준 · 총 이자 ' + wonText(r.totalInterest));
    UI.text('out-mr-monthly', wonText(r.firstPayment));
    UI.text('out-mr-total-interest', wonText(r.totalInterest));
    UI.text('out-mr-total-payment', wonText(r.totalPayment));
    UI.text('out-mr-ratio', pctText(r.interestRatioPct, 1));
    UI.text('out-mr-income40', wonText(r.requiredIncome40));
    UI.text('out-mr-income50', wonText(r.requiredIncome50));
    UI.text('out-mr-safe', wonText(r.safeIncome));
    UI.text('out-mr-stress', wonText(r.stressIncome40));

    UI.html('mr-compare-body', compareBodyHtml(r));
    UI.html('mr-dsr-body', dsrBodyHtml(r));
    UI.html('mr-rate-body', rateBodyHtml(r));
    UI.html('mr-yearly-body', yearlyBodyHtml(r));
    UI.text('mr-summary', buildNote(r));
    listWarnings('mr-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('mr-form')) return;

    UI.bindNumberInput($('mr-monthly'), render);
    UI.bindDecimalInput($('mr-rate'), render);
    var yearsEl = $('mr-years');
    if (yearsEl) {
      yearsEl.addEventListener('input', function () {
        var digits = String(yearsEl.value || '').replace(/[^0-9]/g, '').slice(0, 2);
        var next = digits ? String(parseInt(digits, 10)) : '';
        if (next !== yearsEl.value) yearsEl.value = next;
        render();
      });
    }
    var form = $('mr-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    METHOD_RADIOS.forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'mortgage-reverse.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-mortgage-reverse-' + SHARE.stamp() + '.png'; },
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
