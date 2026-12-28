/* =========================================================
   중소기업 취업자 소득세 감면 계산기 (sme-tax-reduction.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.smeTaxReductionCalc 하나로만 합니다.
   총급여로 산출세액을 추정하고, 청년(만 15~34세, 5년 90%) /
   60세 이상·장애인 등·경력단절 근로자(3년 70%)의 연간·총 감면
   예상액(과세기간별 200만 원 한도)과 경정청구 환급 예상액을 계산합니다.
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

  var TYPE_KEYS = ['youth', 'senior', 'disabled', 'career'];

  /* ---------- 입력 읽기 ---------- */
  function readType() {
    for (var i = 0; i < TYPE_KEYS.length; i++) {
      var el = radioEl('st-type-', TYPE_KEYS[i]);
      if (el && el.checked) return TYPE_KEYS[i];
    }
    return 'youth';
  }

  function readInput() {
    return {
      salary: val('st-salary'),
      dependents: val('st-deps'),
      typeKey: readType(),
      age: val('st-age'),
      militaryMonths: val('st-military'),
      militaryCountable: isChecked('st-mil-count'),
      missedYears: val('st-missed')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      salary: String(val('st-salary')),
      deps: String(val('st-deps')),
      type: readType(),
      age: String(val('st-age')),
      mil: String(val('st-military')),
      milcount: isChecked('st-mil-count') ? '1' : '0',
      missed: String(val('st-missed'))
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.salary != null && q.salary !== '' && $('st-salary')) {
      var s = UI.parse(q.salary);
      if (s >= 0) { setMoney('st-salary', s); applied = true; }
    }
    if (q.deps != null && q.deps !== '' && $('st-deps')) {
      var d = Math.round(UI.parse(q.deps));
      if (d >= 1) { $('st-deps').value = String(d); applied = true; }
    }
    if (q.type && TYPE_KEYS.indexOf(q.type) >= 0) {
      for (var ti = 0; ti < TYPE_KEYS.length; ti++) {
        var tr = radioEl('st-type-', TYPE_KEYS[ti]);
        if (tr) tr.checked = (TYPE_KEYS[ti] === q.type);
      }
      applied = true;
    }
    if (q.age != null && q.age !== '' && $('st-age')) {
      var a = UI.parse(q.age);
      if (a >= 0) { $('st-age').value = String(Math.round(a)); applied = true; }
    }
    if (q.mil != null && q.mil !== '' && $('st-military')) {
      var m = UI.parse(q.mil);
      if (m >= 0) { $('st-military').value = String(Math.round(m)); applied = true; }
    }
    if (q.milcount === '0' || q.milcount === '1') {
      if ($('st-mil-count')) { $('st-mil-count').checked = (q.milcount === '1'); applied = true; }
    }
    if (q.missed != null && q.missed !== '' && $('st-missed')) {
      var mi = Math.round(UI.parse(q.missed));
      if (mi >= 0) { $('st-missed').value = String(mi); applied = true; }
    }
    return applied;
  }

  function recoValues() {
    return {
      salary: String(val('st-salary')),
      gross: String(val('st-salary'))
    };
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }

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
    var el = $('out-st-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) {
        if (r.verdictKey === 'safe') el.classList.add('badge--safe');
        else if (r.verdictKey === 'over') el.classList.add('badge--warn');
        else if (r.verdictKey === 'warn') el.classList.add('badge--warn');
      }
    }
    el.textContent = (r && r.verdictKey !== 'none') ? r.verdict : '—';
  }

  /* ---------- 표 그리기 ---------- */
  function processRows(r) {
    var rows = [];
    function add(label, value, note, cls) {
      rows.push('<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' +
        UI.escape(value) + '</td><td>' + UI.escape(note) + '</td></tr>');
    }
    add('총급여 (연)', wonText(r.salary),
      '근로계약 체결일 현재 만 ' + r.ageInput + '세 · 부양가족 ' + r.dependents + '명(본인 포함)');
    add('− 근로소득공제', wonText(r.earnedDeduction), '소득세법 제47조 (2026년 귀속)');
    add('= 근로소득금액', wonText(r.earnedIncome), '총급여 − 근로소득공제');
    add('− 인적공제(기본공제)', wonText(r.basicDeduction), '1인 150만 원 × ' + r.dependents + '명');
    add('− 4대보험료 공제', wonText(r.insuranceDeduction),
      '국민연금 ' + UI.won(r.pensionDeduction) + ' + 건강보험 ' + UI.won(r.healthDeduction) +
      ' + 장기요양 ' + UI.won(r.ltcDeduction) + ' + 고용보험 ' + UI.won(r.employmentDeduction));
    add('= 과세표준', wonText(r.taxBase), '근로소득금액 − 인적공제 − 4대보험료 공제');
    add('기본세율 적용', UI.pct(r.taxRatePct, 0) + ' − ' + wonText(r.taxDeduction), '소득세법 제55조 누진세율');
    add('= 산출세액', wonText(r.calculatedTax), '과세표준 × 세율 − 누진공제', 'is-highlight');
    add('감면 전 근로소득세액공제', wonText(r.wageCreditBefore), '산출세액의 55%·30% + 총급여별 한도');
    add('감면 전 결정세액', wonText(r.determinedBefore), '산출세액 − 근로소득세액공제 (다른 세액공제 제외)');
    add('감면세액 (연간)', wonText(r.annualReduction),
      r.eligible
        ? (r.typeLabel + ' ' + r.ratePct + '% × 산출세액' + (r.capped ? ' → 연 200만 원 한도 적용' : ' · 200만 원 한도 이내'))
        : '요건 미달 또는 산출세액 없음 — 0원');
    add('재계산 근로소득세액공제', wonText(r.wageCreditAfter),
      '공제액 × (1 − 감면세액 ÷ 산출세액) — ' + wonText(r.wageCreditLost) + ' 감소');
    add('결정세액 감소 (소득세)', wonText(r.netIncomeReduction), '감면세액 − 줄어든 근로소득세액공제');
    add('지방소득세 감소', wonText(r.localReduction), '결정세액 감소분 × 10%');
    add('실제 연간 절감 (소득세 + 지방세)', wonText(r.annualNetSaving),
      '감면 후 결정세액 ' + wonText(r.determinedAfter) + ' · ' + r.years + '년 누적 ' + wonText(r.totalNetSaving), 'is-highlight');
    return rows.join('');
  }

  function yearlyRows(r) {
    var rows = [];
    for (var i = 0; i < r.yearly.length; i++) {
      var y = r.yearly[i];
      rows.push(
        '<tr' + (i === 0 ? ' class="is-highlight"' : '') + '>' +
        '<td>' + y.year + '년차</td>' +
        '<td>' + UI.escape(wonText(y.calculatedTax)) + '</td>' +
        '<td>' + UI.escape(wonText(y.annualReduction)) + (y.capped ? ' <span style="color:var(--muted);font-size:.78rem">(한도)</span>' : '') + '</td>' +
        '<td>' + UI.escape(wonText(y.wageCreditLost)) + '</td>' +
        '<td>' + UI.escape(wonText(y.annualNetSaving)) + '</td>' +
        '<td>' + UI.escape(wonText(y.cumulativeNetSaving)) + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  function typeRows(r) {
    var rows = [];
    for (var i = 0; i < r.typeOptions.length; i++) {
      var o = r.typeOptions[i];
      rows.push(
        '<tr' + (o.highlighted ? ' class="is-highlight"' : '') + '>' +
        '<td>' + UI.escape(o.label) + (o.highlighted ? ' <span style="color:var(--muted);font-size:.78rem">(내 유형)</span>' : '') + '</td>' +
        '<td>' + UI.escape(o.ratePct + '%') + '</td>' +
        '<td>' + UI.escape(o.years + '년') + '</td>' +
        '<td>' + UI.escape(wonText(o.annualReduction)) + (o.capped ? ' <span style="color:var(--muted);font-size:.78rem">(한도)</span>' : '') + '</td>' +
        '<td>' + UI.escape(wonText(o.totalReduction)) + '</td>' +
        '<td>' + UI.escape(wonText(o.annualNetSaving)) + '</td>' +
        '<td>' + UI.escape(wonText(o.totalNetSaving)) + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  function limitText(r) {
    if (!r.eligible) return '대상 아님';
    if (r.calculatedTax <= 0) return '산출세액 0원';
    return r.capped ? '한도 적용 (200만 원)' : '한도 이내';
  }

  function summaryText(r) {
    if (!r || !r.valid) {
      return '총급여와 나이를 입력하면 중소기업 취업자 소득세 감면 예상액을 계산합니다.';
    }
    if (!r.typeEligible) {
      if (r.typeKey === 'youth') {
        return '병역 반영 나이 ' + r.adjustedAgeText + '(만 ' + r.ageInput + '세' +
          (r.militaryDeductMonths > 0 ? ' − 병역 ' + r.militaryDeductMonths + '개월' : '') + ')로 청년 요건(만 15~34세)에 해당하지 않아 감면 대상이 아닙니다. ' +
          '60세 이상이면 유형을 전환하고, 해당된다면 경력단절 근로자·장애인 요건을 확인하세요.';
      }
      return '근로계약 체결일 현재 만 ' + r.ageInput + '세로 60세 이상 요건(만 60세 이상)에 해당하지 않아 감면 대상이 아닙니다.';
    }
    if (r.calculatedTax <= 0) {
      return '총급여 ' + wonText(r.salary) + ' 기준 산출세액이 0원이라 감면할 세금이 없습니다.';
    }
    var s = '총급여 ' + wonText(r.salary) + '(부양가족 ' + r.dependents + '명) 기준 산출세액 ' + wonText(r.calculatedTax) +
      '에 ' + r.typeLabel + ' ' + r.ratePct + '%(' + r.years + '년)를 적용해 연간 ' + wonText(r.annualReduction) + ', ' +
      r.years + '년 동안 ' + wonText(r.totalReduction) + '을 감면받습니다. ';
    if (r.capped) s += '산출세액의 ' + r.ratePct + '%는 ' + wonText(r.rawAnnualReduction) + '이지만 과세기간별 200만 원 한도가 적용됐습니다. ';
    s += '다만 감면을 받으면 근로소득세액공제가 ' + wonText(r.wageCreditBefore) + '에서 ' + wonText(r.wageCreditAfter) + '로 ' + wonText(r.wageCreditLost) +
      ' 줄어, 실제 연간 절감은 소득세 ' + wonText(r.netIncomeReduction) + ' + 지방소득세 ' + wonText(r.localReduction) + ' = ' + wonText(r.annualNetSaving) + '이고 ' +
      r.years + '년 누적 ' + wonText(r.totalNetSaving) + '입니다. ';
    if (r.missedYears > 0) {
      s += '감면을 놓친 ' + r.missedYears + '년치를 경정청구하면 소득세 ' + wonText(r.refundIncome) + ' + 지방소득세 ' + wonText(r.refundLocal) + ' = ' + wonText(r.refundTotal) + '을 돌려받을 수 있습니다(법정신고기한 경과 후 5년 이내).';
    } else {
      s += '감면 신청을 놓쳤다면 법정신고기한이 지난 후 5년 이내 경정청구로 돌려받을 수 있습니다.';
    }
    return s;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '총급여 ' + wonText(r.salary) + ' · 부양가족 ' + r.dependents + '명 · ' + r.typeLongLabel +
      ' · 만 ' + r.ageInput + '세' + (r.militaryCountable && r.militaryMonths > 0 ? ' · 병역 ' + r.militaryMonths + '개월' : '') +
      ' · 놓친 연도 ' + r.missedYears + '년';
    lastSummary =
      '[세후지갑 중소기업 취업자 소득세 감면 계산]\n' +
      '조건: ' + cond + '\n' +
      '· 병역 반영 나이: ' + r.adjustedAgeText + ' → ' + (r.typeEligible ? '대상' : '요건 미달') + '\n' +
      '· 산출세액(추정): ' + wonText(r.calculatedTax) + '\n' +
      '· 감면율·기간: ' + r.typeLabel + ' ' + r.ratePct + '% · ' + r.years + '년 (연 200만 원 한도)\n' +
      '· 연간 감면세액: ' + wonText(r.annualReduction) + (r.capped ? ' (한도 적용)' : '') + ' · ' + r.years + '년 총 ' + wonText(r.totalReduction) + '\n' +
      '· 실제 연간 절감(소득세+지방세): ' + wonText(r.annualNetSaving) + ' · ' + r.years + '년 총 ' + wonText(r.totalNetSaving) + '\n' +
      '· 경정청구 환급 예상(' + r.missedYears + '년): ' + wonText(r.refundTotal);

    lastCard = {
      title: '중소기업 취업자 소득세 감면',
      subtitle: cond,
      headline: {
        label: '연간 감면세액 (산출세액 기준)',
        value: wonText(r.annualReduction),
        sub: r.typeLabel + ' ' + r.ratePct + '% · ' + r.years + '년 · ' + (r.capped ? '연 200만 원 한도 적용' : '연 200만 원 한도 이내')
      },
      rows: [
        { label: '병역 반영 나이', value: r.adjustedAgeText + ' (만 ' + r.ageInput + '세' + (r.militaryDeductMonths > 0 ? ' − ' + r.militaryDeductMonths + '개월' : '') + ')' },
        { label: '산출세액 (추정)', value: wonText(r.calculatedTax) },
        { label: '감면율 · 기간', value: r.ratePct + '% · ' + r.years + '년' },
        { label: '연간 감면세액', value: wonText(r.annualReduction) + (r.capped ? ' (한도)' : '') },
        { label: r.years + '년 총 감면세액', value: wonText(r.totalReduction) },
        { label: '실제 연간 절감 (소득세+지방세)', value: wonText(r.annualNetSaving) },
        { label: r.years + '년 총 실제 절감', value: wonText(r.totalNetSaving) },
        { label: '경정청구 환급 예상 (' + r.missedYears + '년)', value: wonText(r.refundTotal) }
      ],
      notes: [
        '산출세액은 총급여에서 근로소득공제·인적공제(1인 150만 원)·4대보험료 근로자 부담만 공제해 기본세율로 추정한 값입니다. 실제 산출세액은 소득공제·세액공제에 따라 달라집니다.',
        '감면 시 근로소득세액공제는 공제액 × (1 − 감면세액 ÷ 산출세액)로 다시 계산됩니다(조특법 시행령 제27조 제9항). 지방소득세는 감면 후 소득세의 10%입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    var r = Calc.smeTaxReductionCalc(readInput());
    last = r;
    setBadge(r);

    if (!r.valid) {
      UI.text('out-st-hero-label', '연간 감면세액 (산출세액 기준)');
      UI.text('out-st-hero', '—');
      UI.text('out-st-hero-sub', '총급여와 나이를 입력하면 감면 예상액을 계산합니다.');
      ['out-st-rate', 'out-st-years', 'out-st-age', 'out-st-calc-tax', 'out-st-limit', 'out-st-total',
        'out-st-net-annual', 'out-st-net-total', 'out-st-refund', 'out-st-determined'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('st-summary', summaryText(r));
      UI.html('st-process-body', '');
      UI.html('st-yearly-body', '');
      UI.html('st-type-body', '');
      listWarnings('st-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-st-hero-label', '연간 감면세액 (산출세액 기준)');
    UI.text('out-st-hero', wonText(r.annualReduction));
    UI.text('out-st-hero-sub', r.typeLabel + ' ' + r.ratePct + '% × 산출세액 ' + wonText(r.calculatedTax) +
      (r.capped ? ' → 연 200만 원 한도 적용' : '') + ' · ' + r.years + '년 총 ' + wonText(r.totalReduction) +
      ' · 실제 연간 절감 ' + wonText(r.annualNetSaving));
    UI.text('out-st-rate', r.ratePct + '%');
    UI.text('out-st-years', r.years + '년');
    UI.text('out-st-age', '만 ' + r.adjustedAgeText + (r.militaryDeductMonths > 0 ? ' (병역 ' + r.militaryDeductMonths + '개월 차감)' : ''));
    UI.text('out-st-calc-tax', wonText(r.calculatedTax));
    UI.text('out-st-limit', limitText(r));
    UI.text('out-st-total', wonText(r.totalReduction));
    UI.text('out-st-net-annual', wonText(r.annualNetSaving));
    UI.text('out-st-net-total', wonText(r.totalNetSaving));
    UI.text('out-st-refund', wonText(r.refundTotal));
    UI.text('out-st-determined', wonText(r.determinedBefore) + ' → ' + wonText(r.determinedAfter));
    UI.text('st-summary', summaryText(r));
    UI.html('st-process-body', processRows(r));
    UI.html('st-yearly-body', r.yearly.length ? yearlyRows(r) : '');
    UI.html('st-type-body', typeRows(r));
    listWarnings('st-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('st-form')) return;

    UI.bindNumberInput($('st-salary'), render);
    UI.bindNumberInput($('st-age'), render);
    UI.bindNumberInput($('st-military'), render);
    UI.bindNumberInput($('st-deps'), render);
    UI.bindNumberInput($('st-missed'), render);

    var form = $('st-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'sme-tax-reduction.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-sme-tax-reduction-' + SHARE.stamp() + '.png'; },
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
