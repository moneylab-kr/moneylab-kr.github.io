/* =========================================================
   알바 주휴수당 · 최저시급 · 월 실수령 (parttime-weekly.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.parttimeCalc 하나로만 합니다.
   - 근로기준법 제55조 제1항·제18조 제3항, 시행령 제30조 제1항
   - 2026년 최저임금 10,320원 (고용노동부 고시 제2025-47호)
     2027년 최저임금 10,700원 (고용노동부 고시 제2026-60호, 3.7% 인상)
   - 주휴시간 = 1주 소정근로시간 ÷ 40 × 8 (최대 8시간), 주 15시간 이상 + 개근
   - 실수령: 근로자 4대보험·근로소득세 / 프리랜서 3.3% / 공제 없음
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentYear() { return isChecked('pw-year-2026') ? '2026' : '2027'; }
  function currentMode() {
    if (isChecked('pw-mode-freelance')) return 'freelance';
    if (isChecked('pw-mode-none')) return 'none';
    return 'employee';
  }

  function readInput() {
    return {
      year: currentYear(),
      wage: val('pw-wage'),
      hours: val('pw-hours'),
      attend: !isChecked('pw-attend-n'),
      mode: currentMode()
    };
  }

  function contextParams() {
    return {
      year: currentYear(),
      wage: String(Math.round(val('pw-wage'))),
      hours: String(val('pw-hours')),
      attend: isChecked('pw-attend-n') ? '0' : '1',
      mode: currentMode()
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.year === '2026' || q.year === '2027') {
      if ($('pw-year-2026')) { $('pw-year-2026').checked = (q.year === '2026'); $('pw-year-2027').checked = (q.year === '2027'); applied = true; }
    }
    if (q.wage != null && q.wage !== '') {
      var w = UI.parse(q.wage);
      if (isFinite(w) && w > 0 && $('pw-wage')) { $('pw-wage').value = UI.won(w); applied = true; }
    }
    if (q.hours != null && q.hours !== '') {
      var h = UI.parse(q.hours);
      if (isFinite(h) && h > 0 && $('pw-hours')) { $('pw-hours').value = String(h); applied = true; }
    }
    if (q.attend != null && q.attend !== '') {
      var yes = q.attend === '1' || q.attend === 'true';
      if ($('pw-attend-y')) { $('pw-attend-y').checked = yes; $('pw-attend-n').checked = !yes; applied = true; }
    }
    if (q.mode && ['employee', 'freelance', 'none'].indexOf(String(q.mode)) >= 0) {
      var m = String(q.mode);
      if ($('pw-mode-employee')) { $('pw-mode-employee').checked = (m === 'employee'); }
      if ($('pw-mode-freelance')) { $('pw-mode-freelance').checked = (m === 'freelance'); }
      if ($('pw-mode-none')) { $('pw-mode-none').checked = (m === 'none'); }
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) out.wage = String(last.wage);
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function hourText(h) { return (Math.round(h * 100) / 100) + '시간'; }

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
    var el = $('out-pw-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.verdictKey === 'safe') el.classList.add('badge--safe');
        else if (r.verdictKey === 'warn') el.classList.add('badge--warn');
        else if (r.verdictKey === 'over') el.classList.add('badge--over');
      }
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function modeLabel(mode) {
    if (mode === 'freelance') return '프리랜서 3.3% 원천징수';
    if (mode === 'none') return '공제 없음';
    return '근로자 4대보험·근로소득세';
  }

  function buildNote(r) {
    var parts = [];
    if (r.eligible) {
      parts.push(r.yearLabel + ' 최저시급 ' + wonText(r.minWage) + ' 기준, 주 ' + hourText(r.weeklyHours) + ' 근무면 주휴시간 ' +
        hourText(r.holidayHours) + ' · 주휴수당 ' + wonText(r.holidayPay) + '입니다.');
    } else if (r.weeklyHours < 15) {
      parts.push('주 소정근로시간이 ' + hourText(r.weeklyHours) + '으로 15시간 미만이라 주휴수당이 없습니다(4주 평균 기준).');
    } else {
      parts.push('그 주 소정근로일에 결근이 있어 이번 주 주휴수당은 없습니다.');
    }
    parts.push('주급(주휴 포함) ' + wonText(r.weeklyTotal) + ' · 월 환산 ' + r.monthlyHours + '시간(주휴 ' + r.monthlyHolidayHours +
      '시간 포함) × ' + wonText(r.wage) + ' = 월 세전 ' + wonText(r.monthlyGross) + '입니다.');
    parts.push(modeLabel(r.effectiveMode) + ' 기준 월 공제 ' + wonText(r.totalDeduction) + '을 빼면 월 실수령 ' + wonText(r.netMonthly) + '입니다.');
    if (r.mode === 'employee' && r.weeklyHours < 15) {
      parts.push('주 15시간 미만은 4대보험 가입 대상이 아닐 수 있어 공제 없이 계산했습니다.');
    }
    parts.push('주휴수당을 포함한 실질 시급은 ' + wonText(r.effectiveHourly) + '입니다.');
    return parts.join(' ');
  }

  /* ---------- 표 ---------- */
  function calcBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var out = [];
    out.push(row('적용 연도', r.yearLabel, r.source + ' · 최저시급 ' + wonText(r.minWage)));
    out.push(row('시급', wonText(r.wage), r.belowMin ? '최저시급보다 ' + wonText(r.shortfall) + ' 낮음' : (r.wage === r.minWage ? '최저시급과 같음' : '최저시급 이상')));
    out.push(row('1주 소정근로시간', hourText(r.weeklyHours), r.attend ? '소정근로일 개근' : '결근 있음 (그 주 주휴 없음)'));
    out.push(row('주휴시간', hourText(r.holidayHours), '1주 소정근로시간 ÷ 40 × 8 (최대 8시간)', 'is-highlight'));
    out.push(row('주휴수당 (1주)', wonText(r.holidayPay), hourText(r.holidayHours) + ' × ' + wonText(r.wage), 'is-highlight'));
    out.push(row('주급 (소정근로)', wonText(r.weeklyBasePay), hourText(r.weeklyHours) + ' × ' + wonText(r.wage)));
    out.push(row('주급 (주휴 포함)', wonText(r.weeklyTotal), '소정근로 주급 + 주휴수당'));
    out.push(row('월 환산 근로시간', r.monthlyHours + '시간', '(주 소정근로 ' + r.monthlyWorkHours + 'h + 주휴 ' + r.monthlyHolidayHours + 'h) × 365 ÷ 7 ÷ 12'));
    out.push(row('월 급여 (세전)', wonText(r.monthlyGross), r.monthlyHours + '시간 × ' + wonText(r.wage) + ' (월 주휴수당 ' + wonText(r.monthlyHolidayPay) + ' 포함)', 'is-highlight'));
    out.push(row('실수령 기준', modeLabel(r.effectiveMode), r.mode === 'employee' && r.weeklyHours < 15 ? '주 15시간 미만은 4대보험 대상이 아닐 수 있음' : '4대보험·세금 추정'));
    if (r.effectiveMode === 'employee') {
      out.push(row('4대보험 (본인)', wonText(r.insurance.total), '국민연금 ' + wonText(r.insurance.pension) + ' · 건강보험 ' + wonText(r.insurance.health) + ' · 장기요양 ' + wonText(r.insurance.ltc) + ' · 고용보험 ' + wonText(r.insurance.employment)));
      out.push(row('근로소득세 + 지방소득세', wonText(r.incomeTax + r.localTax), '소득세 ' + wonText(r.incomeTax) + ' + 지방소득세 ' + wonText(r.localTax)));
    } else if (r.effectiveMode === 'freelance') {
      out.push(row('원천징수 3.3%', wonText(r.withholding), '소득세 3% + 지방소득세 0.3% · 다음 해 5월 종합소득세 정산'));
    } else {
      out.push(row('공제', '0원', '4대보험·세금 공제 없음'));
    }
    out.push(row('월 공제 합계', wonText(r.totalDeduction), '세전 월급의 ' + r.deductionRatePct + '%'));
    out.push(row('월 실수령 (예상)', wonText(r.netMonthly), '월 급여 − 공제', 'is-highlight'));
    out.push(row('주휴 포함 실질 시급', wonText(r.effectiveHourly), '주급(주휴 포함) ÷ 주 소정근로시간'));
    return out.join('');
  }

  function hoursBodyHtml(r) {
    var out = [];
    for (var i = 0; i < r.hoursTable.length; i++) {
      var h = r.hoursTable[i];
      var cur = h.hours === r.weeklyHours;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + h.hours + '시간' + (cur ? ' (입력)' : '') + '</td><td>' +
        (h.eligible ? hourText(h.holidayHours) : '없음') + '</td><td>' + wonText(h.holidayPay) + '</td><td>' +
        wonText(h.weeklyTotal) + '</td><td>' + h.monthlyHours + '시간</td><td>' + wonText(h.monthlyGross) + '</td></tr>');
    }
    return out.join('');
  }

  function minBodyHtml(r) {
    var out = [];
    for (var i = 0; i < r.wageHistory.length; i++) {
      var w = r.wageHistory[i];
      var cur = r.yearLabel === w.year;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + UI.escape(w.year) + (cur ? ' (적용)' : '') + '</td><td>' +
        wonText(w.wage) + '</td><td>' + wonText(w.wage * 8) + '</td><td>' + wonText(w.wage * 209) + '</td><td>+' + w.raisePct + '%</td></tr>');
    }
    return out.join('');
  }

  function netBodyHtml(r) {
    var out = [];
    for (var i = 0; i < r.netCompare.length; i++) {
      var n = r.netCompare[i];
      var cur = n.key === r.effectiveMode;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + UI.escape(n.label) + (cur ? ' (입력)' : '') + '</td><td>' +
        wonText(n.deduction) + '</td><td>' + wonText(n.netMonthly) + '</td><td>' + UI.escape(n.note) + '</td></tr>');
    }
    return out.join('');
  }

  function clearOutputs() {
    ['out-pw-hero', 'out-pw-hero-sub', 'out-pw-holiday-hours', 'out-pw-weekly-base', 'out-pw-weekly-total',
      'out-pw-monthly-hours', 'out-pw-monthly', 'out-pw-monthly-holiday', 'out-pw-net', 'out-pw-deduction',
      'out-pw-effective', 'out-pw-min'].forEach(function (id) { UI.text(id, '—'); });
    UI.html('pw-calc-body', '');
    UI.html('pw-hours-body', '');
    UI.html('pw-min-body', '');
    UI.html('pw-net-body', '');
  }

  function render() {
    var input = readInput();
    var r = Calc.parttimeCalc(input);
    last = r;
    setVerdictBadge(r);

    if (!r.valid) {
      clearOutputs();
      UI.text('pw-note', '시급과 1주 소정근로시간을 입력하면 주휴수당과 월 실수령액을 계산합니다.');
      listWarnings('pw-warning', ['시급과 1주 소정근로시간을 0보다 크게 입력하세요.']);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-pw-hero', wonText(r.holidayPay));
    UI.text('out-pw-hero-sub', r.yearLabel + ' 최저시급 ' + wonText(r.minWage) + ' · 주 ' + hourText(r.weeklyHours) + ' × ' + wonText(r.wage) + ' → 주휴 ' + hourText(r.holidayHours) + ' · 주급 ' + wonText(r.weeklyTotal) + ' (주휴 포함)');
    UI.text('out-pw-holiday-hours', hourText(r.holidayHours));
    UI.text('out-pw-weekly-base', wonText(r.weeklyBasePay));
    UI.text('out-pw-weekly-total', wonText(r.weeklyTotal));
    UI.text('out-pw-monthly-hours', r.monthlyHours + '시간');
    UI.text('out-pw-monthly', wonText(r.monthlyGross));
    UI.text('out-pw-monthly-holiday', wonText(r.monthlyHolidayPay));
    UI.text('out-pw-net', wonText(r.netMonthly));
    UI.text('out-pw-deduction', wonText(r.totalDeduction));
    UI.text('out-pw-effective', wonText(r.effectiveHourly));
    UI.text('out-pw-min', r.belowMin ? '미달 · ' + wonText(r.shortfall) + ' 부족' : (r.wage === r.minWage ? '최저시급과 같음' : '최저시급 이상 · ' + wonText(r.wage - r.minWage)));

    UI.html('pw-calc-body', calcBodyHtml(r));
    UI.html('pw-hours-body', hoursBodyHtml(r));
    UI.html('pw-min-body', minBodyHtml(r));
    UI.html('pw-net-body', netBodyHtml(r));
    UI.text('pw-note', buildNote(r));
    listWarnings('pw-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.yearLabel + ' 시급 ' + wonText(r.wage) + ' · 주 ' + hourText(r.weeklyHours) + ' · ' + modeLabel(r.effectiveMode);
    lastSummary =
      '[세후지갑 주휴수당·알바 실수령]\n' +
      '조건: ' + cond + '\n' +
      '· 주휴시간: ' + hourText(r.holidayHours) + '\n' +
      '· 주휴수당(1주): ' + wonText(r.holidayPay) + '\n' +
      '· 주급(주휴 포함): ' + wonText(r.weeklyTotal) + '\n' +
      '· 월 급여(세전): ' + wonText(r.monthlyGross) + ' (' + r.monthlyHours + '시간)\n' +
      '· 월 공제: ' + wonText(r.totalDeduction) + '\n' +
      '· 월 실수령(예상): ' + wonText(r.netMonthly) + '\n' +
      '· 주휴 포함 실질 시급: ' + wonText(r.effectiveHourly) +
      (r.belowMin ? '\n· 최저임금 미달: ' + r.yearLabel + ' 최저시급 ' + wonText(r.minWage) : '');

    lastCard = {
      title: '주휴수당 · 알바 실수령',
      subtitle: cond,
      headline: {
        label: '주휴수당 (1주)',
        value: wonText(r.holidayPay),
        sub: '주휴 ' + hourText(r.holidayHours) + ' · 월 세전 ' + wonText(r.monthlyGross) + ' · 실수령 ' + wonText(r.netMonthly)
      },
      rows: [
        { label: '주휴시간', value: hourText(r.holidayHours) },
        { label: '주급 (주휴 포함)', value: wonText(r.weeklyTotal) },
        { label: '월 급여 (세전)', value: wonText(r.monthlyGross) },
        { label: '월 공제 합계', value: wonText(r.totalDeduction) },
        { label: '월 실수령 (예상)', value: wonText(r.netMonthly) },
        { label: '주휴 포함 실질 시급', value: wonText(r.effectiveHourly) }
      ],
      notes: [
        r.yearLabel + ' 최저임금 ' + wonText(r.minWage) + ' — ' + r.source + '. 주휴수당 = 1주 소정근로시간 ÷ 40 × 8 × 시급(최대 8시간), 주 15시간 이상 + 소정근로일 개근(근로기준법 제55조·제18조 제3항, 시행령 제30조).',
        '실수령액은 4대보험·근로소득세를 연간 환산 급여 기준으로 추정한 참고용 금액입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('pw-form');
    if (!form) return;

    UI.bindNumberInput($('pw-wage'), render);
    UI.bindNumberInput($('pw-hours'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['pw-year-2027', 'pw-year-2026', 'pw-attend-y', 'pw-attend-n', 'pw-mode-employee', 'pw-mode-freelance', 'pw-mode-none'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'parttime-weekly.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-parttime-weekly-' + SHARE.stamp() + '.png'; },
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
