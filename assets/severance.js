/* =========================================================
   퇴직금 실수령액 · 실업급여(구직급여) 계산기 페이지 로직
   ---------------------------------------------------------
   탭 2종
     ① 퇴직금 실수령액 (퇴직소득세·지방소득세 반영)
     ② 실업급여(구직급여) 예상 수령액·수급기간 (2026년 기준)
   계산은 calc-core.js 에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  function tr(label, value, strong) {
    return '<tr' + (strong ? ' style="font-weight:750;color:var(--accent-dark)"' : '') +
      '><td>' + label + '</td><td>' + value + '</td></tr>';
  }

  function setWarning(id, list) {
    var box = $(id);
    if (!box) return;
    if (list && list.length) {
      box.hidden = false;
      box.innerHTML = list.map(function (t) { return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>'; }).join('');
    } else {
      box.hidden = true;
      box.innerHTML = '';
    }
  }

  /* ---------- ① 퇴직금 실수령액 ---------- */
  function renderSeverance() {
    var r = Calc.severanceCalc({
      startDate: $('sev-start') ? $('sev-start').value : '',
      endDate: $('sev-end') ? $('sev-end').value : '',
      wage3m: val('sev-wage')
    });

    UI.text('out-sev-net', UI.won(r.net) + '원');
    UI.text('out-sev-gross', UI.won(r.severance) + '원');
    UI.text('out-sev-tax', UI.won(r.incomeTax) + '원');
    UI.text('out-sev-local', UI.won(r.localTax) + '원');
    UI.text('out-sev-avg', UI.won(r.avgDaily) + '원');
    UI.text('out-sev-days', r.valid ? UI.won(r.workDays) + '일' : '—');
    UI.text('out-sev-eff', r.severance > 0 ? UI.pct(r.effectiveRatePct, 2) : '—');

    if (!r.valid) {
      UI.text('out-sev-net-sub', '입사일과 퇴직일을 확인하세요');
      UI.text('sev-note', '입사일과 퇴직일을 올바르게 입력하면 퇴직금과 퇴직소득세를 계산합니다.');
    } else if (!r.eligible) {
      UI.text('out-sev-net-sub', '법정 퇴직금 대상이 아닙니다');
      UI.text('sev-note',
        r.workDays + '일 재직은 계속근로 1년(365일) 미만으로 법정 퇴직금이 0원입니다. ' +
        '취업규칙이나 근로계약에서 1년 미만 근로자에게도 퇴직금을 지급하기로 정했다면 회사 기준을 따르세요.');
    } else {
      UI.text('out-sev-net-sub',
        '퇴직금 ' + UI.won(r.severance) + '원에서 퇴직소득세·지방소득세 ' + UI.won(r.totalTax) + '원을 뺀 금액');
      UI.text('sev-note',
        r.periodStart + ' ~ ' + r.periodEnd + ' 기준 재직 ' + UI.won(r.workDays) + '일, ' +
        '퇴직 전 3개월(' + r.periodStart + ' ~ ' + r.periodEnd + ', ' + r.days3m + '일) 임금 총액 ' +
        UI.won(r.wage3m) + '원으로 계산했습니다. 근속연수는 ' + r.years + '년(1년 미만 기간은 1년으로 올림)입니다. ' +
        '평균임금이 통상임금보다 낮으면 통상임금을 기준으로 해야 하며, 상여·연차수당의 산입 범위는 회사 규정과 법령에 따라 달라집니다.');
    }

    setWarning('sev-warning', r.warnings);

    if (!r.valid) {
      UI.html('sev-breakdown-body', '');
      return;
    }

    var rows = [
      tr('재직일수', UI.won(r.workDays) + '일 (' + UI.escape($('sev-start').value) + ' ~ ' + UI.escape($('sev-end').value) + ')'),
      tr('퇴직 전 3개월 일수', r.days3m + '일 (' + r.periodStart + ' ~ ' + r.periodEnd + ')'),
      tr('1일 평균임금', UI.won(r.avgDaily) + '원 (' + UI.won(r.wage3m) + '원 ÷ ' + r.days3m + '일)'),
      tr('퇴직금 (세전)', UI.won(r.severance) + '원 <span style="color:var(--muted);font-weight:600">(평균임금 × 30 × ' + UI.won(r.workDays) + ' ÷ 365)</span>', true),
      tr('근속연수', r.years + '년'),
      tr('근속연수공제', UI.won(r.serviceDeduction) + '원'),
      tr('환산급여', UI.won(r.convertedSalary) + '원 <span style="color:var(--muted);font-weight:600">((퇴직금 − 근속연수공제) × 12 ÷ ' + r.years + ')</span>'),
      tr('환산급여공제', UI.won(r.convertedDeduction) + '원'),
      tr('과세표준', UI.won(r.taxBase) + '원'),
      tr('환산산출세액', UI.won(r.convertedTax) + '원 <span style="color:var(--muted);font-weight:600">(세율 ' + UI.pct(r.ratePct, 0) + ')</span>'),
      tr('퇴직소득세', UI.won(r.incomeTax) + '원 <span style="color:var(--muted);font-weight:600">(환산산출세액 × ' + r.years + ' ÷ 12)</span>'),
      tr('지방소득세', UI.won(r.localTax) + '원 <span style="color:var(--muted);font-weight:600">(퇴직소득세 × 10%)</span>'),
      tr('실수령액', UI.won(r.net) + '원', true)
    ];
    UI.html('sev-breakdown-body', rows.join(''));
  }

  /* ---------- ② 실업급여(구직급여) ---------- */
  function renderUnemployment() {
    var hoursEl = $('unemp-hours');
    var r = Calc.unemploymentCalc({
      monthlyWage: val('unemp-wage'),
      dailyHours: hoursEl ? hoursEl.value : 8,
      age: val('unemp-age'),
      disabled: checked('unemp-disabled'),
      insuredYears: val('unemp-years')
    });

    UI.text('out-unemp-total', UI.won(r.total) + '원');
    UI.text('out-unemp-daily', UI.won(r.daily) + '원');
    UI.text('out-unemp-days', r.days + '일');
    UI.text('out-unemp-monthly', UI.won(r.monthly30) + '원');
    UI.text('out-unemp-avg', UI.won(r.avgDaily) + '원');

    var appliedText = r.applied === 'upper' ? '상한액 적용'
      : r.applied === 'lower' ? '하한액 적용'
      : r.applied === 'base' ? '평균임금의 60% 그대로 적용' : '—';
    UI.text('out-unemp-daily-sub', appliedText);

    if (!r.valid) {
      UI.text('out-unemp-total-sub', '이직 전 월평균 임금을 입력하세요');
      UI.text('unemp-note', '이직 전 월평균 임금을 입력하면 2026년 기준 예상 수급액과 수급기간을 계산합니다.');
      setWarning('unemp-warning', ['이직 전 월평균 임금을 입력하세요.']);
      UI.html('unemp-breakdown-body', '');
      return;
    }

    UI.text('out-unemp-total-sub',
      '1일 ' + UI.won(r.daily) + '원 × ' + r.days + '일 (7일 대기기간 제외)');

    var seniorText = r.disabled ? '장애인' : (r.age >= 50 ? '만 ' + r.age + '세 · 50세 이상' : '만 ' + r.age + '세 · 50세 미만');
    var note = '이직 전 월평균 임금 ' + UI.won(r.monthlyWage) + '원의 60%는 1일 ' + UI.won(r.baseDaily) + '원이고, ';
    if (r.applied === 'lower') {
      note += '하한액 ' + UI.won(r.lowerDaily) + '원보다 낮아 하한액을 적용했습니다. ';
    } else if (r.applied === 'upper') {
      note += '상한액 ' + UI.won(r.upperDaily) + '원보다 높아 상한액을 적용했습니다. ';
    } else {
      note += '하한액 ' + UI.won(r.lowerDaily) + '원과 상한액 ' + UI.won(r.upperDaily) + '원 사이여서 그대로 적용했습니다. ';
    }
    note += UI.won(r.hours) + '시간 근무 기준이며, ' + seniorText + '·고용보험 가입 ' + r.insuredYears + '년으로 소정급여일수 ' + r.days + '일이 적용됩니다. ' +
      '2026년 1월 1일 이후 이직자 기준입니다.';
    UI.text('unemp-note', note);

    var warnings = [];
    if (r.hours < 8) {
      warnings.push('1일 소정근로시간이 ' + r.hours + '시간이면 하한액은 최저임금 10,320원 × ' + r.hours + '시간 × 80% = ' + UI.won(r.lowerDaily) + '원으로 낮아집니다.');
    }
    if (r.insuredYears < 1) {
      warnings.push('고용보험 가입기간이 1년 미만이면 소정급여일수는 120일입니다. 수급 자격에는 피보험단위기간 180일 이상 등 별도 요건이 있습니다.');
    }
    setWarning('unemp-warning', warnings);

    var appliedLabel = r.applied === 'upper' ? '상한액 적용'
      : r.applied === 'lower' ? '하한액 적용' : '평균임금의 60% 적용';
    var rows = [
      tr('이직 전 월평균 임금', UI.won(r.monthlyWage) + '원'),
      tr('1일 평균임금 (월평균 ÷ 30)', UI.won(r.avgDaily) + '원'),
      tr('평균임금의 60%', UI.won(r.baseDaily) + '원'),
      tr('하한액 (10,320원 × ' + r.hours + '시간 × 80%)', UI.won(r.lowerDaily) + '원'),
      tr('상한액 (2026년, 113,500원 × 60%)', UI.won(r.upperDaily) + '원'),
      tr('적용 1일 구직급여액', UI.won(r.daily) + '원 <span style="color:var(--muted);font-weight:600">(' + appliedLabel + ')</span>', true),
      tr('소정급여일수', r.days + '일 <span style="color:var(--muted);font-weight:600">(' + seniorText + ' · 가입 ' + r.insuredYears + '년)</span>'),
      tr('총 예상 수급액', UI.won(r.total) + '원', true)
    ];
    UI.html('unemp-breakdown-body', rows.join(''));
  }

  /* ---------- 탭 전환 ---------- */
  function readTab() { return checked('tab-unemployment') ? 'unemployment' : 'severance'; }

  function render() {
    var isUnemp = readTab() === 'unemployment';
    ['sev-form', 'result-severance', 'sev-table-card'].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = isUnemp;
    });
    ['unemp-form', 'result-unemployment', 'unemp-table-card'].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = !isUnemp;
    });
    renderSeverance();
    renderUnemployment();
  }

  function init() {
    var sevForm = $('sev-form');
    var unempForm = $('unemp-form');
    if ((!sevForm && !unempForm) || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    ['sev-wage', 'unemp-wage', 'unemp-age', 'unemp-years'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    [sevForm, unempForm].forEach(function (form) {
      if (!form) return;
      form.addEventListener('input', render);
      form.addEventListener('change', render);
      UI.bindChips(form, render);
    });

    ['tab-severance', 'tab-unemployment'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
