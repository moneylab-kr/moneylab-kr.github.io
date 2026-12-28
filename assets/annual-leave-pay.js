/* =========================================================
   연차수당 · 미사용 연차 보상금 계산기 (annual-leave-pay.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.annualLeavePayCalc 하나로만 합니다.
   입사일·기준일 → 입사일 기준 연차 발생 일수(근로기준법 제60조),
   월 통상임금(÷209×8) 또는 일급 → 1일 통상임금,
   미사용 연차 일수 × 1일 통상임금 = 예상 연차수당.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function raw(id) { return $(id) ? String($(id).value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentMode() { return isChecked('al-mode-daily') ? 'daily' : 'monthly'; }
  function currentSize() { return isChecked('al-size-under') ? 'underFive' : 'fivePlus'; }

  function readInput() {
    return {
      hire: raw('al-hire'),
      base: raw('al-base'),
      mode: currentMode(),
      monthlyWage: val('al-monthly'),
      dailyWage: val('al-daily'),
      dayHours: val('al-hours'),
      monthHours: val('al-month-hours'),
      unusedDays: val('al-unused'),
      size: currentSize(),
      promote: isChecked('al-promote'),
      quit: isChecked('al-quit')
    };
  }

  function contextParams() {
    return {
      hire: raw('al-hire'),
      base: raw('al-base'),
      mode: currentMode(),
      monthly: String(val('al-monthly')),
      daily: String(val('al-daily')),
      hours: String(val('al-hours')),
      mh: String(val('al-month-hours')),
      unused: String(val('al-unused')),
      size: currentSize(),
      promote: isChecked('al-promote') ? '1' : '0',
      quit: isChecked('al-quit') ? '1' : '0'
    };
  }

  var MODE_RADIOS = ['al-mode-monthly', 'al-mode-daily'];
  var SIZE_RADIOS = ['al-size-five', 'al-size-under'];

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  function applyParams(q) {
    var applied = false;
    if (q.hire != null && /^\d{4}-\d{2}-\d{2}$/.test(String(q.hire)) && $('al-hire')) {
      $('al-hire').value = String(q.hire); applied = true;
    }
    if (q.base != null && /^\d{4}-\d{2}-\d{2}$/.test(String(q.base)) && $('al-base')) {
      $('al-base').value = String(q.base); applied = true;
    }
    if (q.mode === 'monthly' || q.mode === 'daily') {
      checkOnly(MODE_RADIOS, q.mode === 'daily' ? 'al-mode-daily' : 'al-mode-monthly');
      applied = true;
    }
    var numKeys = [['monthly', 'al-monthly', 0, 1000000000000], ['daily', 'al-daily', 0, 1000000000000],
      ['hours', 'al-hours', 0, 24], ['mh', 'al-month-hours', 1, 400], ['unused', 'al-unused', 0, 60]];
    for (var i = 0; i < numKeys.length; i++) {
      var k = numKeys[i][0], id = numKeys[i][1], lo = numKeys[i][2], hi = numKeys[i][3];
      if (q[k] != null && q[k] !== '') {
        var v = UI.parse(q[k]);
        if (isFinite(v) && v >= lo && v <= hi && $(id)) {
          $(id).value = (id === 'al-hours' || id === 'al-unused' || id === 'al-month-hours') ? String(v) : UI.won(v);
          applied = true;
        }
      }
    }
    if (q.size === 'fivePlus' || q.size === 'underFive') {
      checkOnly(SIZE_RADIOS, q.size === 'underFive' ? 'al-size-under' : 'al-size-five');
      applied = true;
    }
    if (q.promote != null) { if ($('al-promote')) $('al-promote').checked = String(q.promote) === '1' || String(q.promote) === 'true'; applied = true; }
    if (q.quit != null) { if ($('al-quit')) $('al-quit').checked = String(q.quit) === '1' || String(q.quit) === 'true'; applied = true; }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.wage = String(last.monthlyWageEquiv);
      out.daily = String(last.dailyWageWon);
      out.hourly = String(last.hourlyWageWon);
      out.unused = String(last.unusedDays);
      out.accrued = String(last.accruedDays);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function dayText(n) { return (Math.round(n * 10) / 10) + '일'; }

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
    var el = $('out-al-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.verdictKey === 'good') el.classList.add('badge--safe');
        else if (r.verdictKey === 'warn') el.classList.add('badge--warn');
        else if (r.verdictKey === 'over') el.classList.add('badge--over');
      }
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function serviceLabel(r) {
    return r.serviceYears + '년 ' + r.serviceMonths + '개월 ' + r.serviceDays + '일';
  }

  function buildNote(r) {
    var parts = [];
    if (r.firstYear) {
      parts.push('입사 ' + r.hire + '일부터 기준일 ' + r.base + '까지 ' + r.accruedDays + '개월이 지나 연차 ' + r.accruedDays +
        '일이 발생했습니다(1년 미만 1개월 개근 시 1일, 최대 11일). 다음 연차는 ' + r.nextAccrualDate + '에 ' + r.nextAccrualDays + '일이 발생합니다.');
    } else {
      parts.push('입사 ' + r.hire + ' 기준 ' + r.anniversaryCount + '년차로 이번 연차연도(' + r.periodStart + ' ~ ' + r.periodEnd + ') 발생 연차는 ' +
        r.accruedDays + '일입니다(1년 이상 15일, 3년 이상 매 2년 1일 가산, 최대 25일). 다음 연차는 ' + r.nextAccrualDate + '에 ' +
        r.nextAccrualDays + '일이 발생합니다.');
    }
    parts.push('월 통상임금 ' + wonText(r.monthlyWageEquiv) + ' 기준 통상시급 ' + wonText(r.hourlyWageWon) + ', 1일 통상임금 ' + wonText(r.dailyWageWon) +
      (r.mode === 'daily' ? '(일급 입력)' : '(통상시급 × ' + r.dayHours + '시간)') + '입니다.');
    parts.push('발생 ' + dayText(r.accruedDays) + ' 중 ' + dayText(r.unusedDays) + ' 미사용이면 연차수당은 ' +
      wonText(r.dailyWageWon) + ' × ' + dayText(r.unusedDays) + ' = ' + wonText(r.annualLeavePay) + '입니다(세전).');
    if (r.quit) parts.push('퇴사 시 남은 연차는 전부 수당으로 정산되며 퇴직일부터 14일 이내 지급이 원칙입니다.');
    else if (r.promote) parts.push('회사가 적법하게 사용촉진(서면 촉구·통보)을 마쳤다면 미사용 연차 보상 의무가 없습니다.');
    return parts.join(' ');
  }

  /* ---------- 표 ---------- */
  function calcBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var out = [];
    out.push(row('입사일 · 기준일', r.hire + ' ~ ' + r.base, '입사일 기준 연차 발생 계산'));
    out.push(row('근속 기간', serviceLabel(r), '기준일까지 ' + UI.won(r.totalDays) + '일'));
    if (r.firstYear) {
      out.push(row('발생 연차 (1년 미만)', dayText(r.accruedDays), '1개월 개근 시 1일 · 최대 11일 · 입사일로부터 1년 안에 사용'));
    } else {
      out.push(row('발생 연차 (' + r.anniversaryCount + '년차)', dayText(r.accruedDays),
        '15일 + ' + Math.floor((r.anniversaryCount - 1) / 2) + '일 가산 (3년 이상 매 2년 1일, 최대 25일)'));
    }
    out.push(row('이번 연차연도', r.periodStart + ' ~ ' + r.periodEnd, '다음 발생일 ' + r.nextAccrualDate + ' · ' + dayText(r.nextAccrualDays) + ' (D-' + r.daysToNext + ')'));
    if (r.mode === 'daily') {
      out.push(row('일급', wonText(r.dailyWageInput), '일급 입력 기준'));
      out.push(row('통상시급', wonText(r.hourlyWageWon), '일급 ' + wonText(r.dailyWageInput) + ' ÷ ' + r.dayHours + '시간'));
      out.push(row('1일 소정근로시간', r.dayHours + '시간', '소정근로시간'));
      out.push(row('1일 통상임금', wonText(r.dailyWageWon), '일급 그대로', 'is-highlight'));
    } else {
      out.push(row('월 통상임금', wonText(r.monthlyWage), '기본급 + 매월 고정 수당 등'));
      out.push(row('월 환산 시간', r.monthHours + '시간', '주 40시간제 (40+8) × 365 ÷ 7 ÷ 12 ≒ 209시간'));
      out.push(row('통상시급', wonText(r.hourlyWageWon), wonText(r.monthlyWage) + ' ÷ ' + r.monthHours + '시간'));
      out.push(row('1일 소정근로시간', r.dayHours + '시간', '주 40시간제 1일 8시간'));
      out.push(row('1일 통상임금', wonText(r.dailyWageWon), '통상시급 × ' + r.dayHours + '시간', 'is-highlight'));
    }
    out.push(row('미사용 연차', dayText(r.unusedDays), '발생 ' + dayText(r.accruedDays) + ' − 사용 ' + dayText(r.usedDays)));
    out.push(row('예상 연차수당', wonText(r.annualLeavePay), '1일 통상임금 × 미사용 ' + dayText(r.unusedDays), 'is-highlight'));
    return out.join('');
  }

  function leaveBodyHtml(r) {
    var html = [];
    html.push('<tr><td>1년 미만</td><td>월 개근 시 1일 (최대 11일)</td></tr>');
    for (var y = 1; y <= 25; y++) {
      var days = Calc.annualLeaveDaysOf(y);
      var isNow = !r.firstYear && y === r.anniversaryCount;
      var cls = isNow ? ' class="is-highlight"' : '';
      html.push('<tr' + cls + '><td>' + y + '년' + (isNow ? ' (현재)' : '') + '</td><td>' + days + '일</td></tr>');
    }
    return html.join('');
  }

  function daysBodyHtml(r) {
    var wanted = [1, 2, 3, 5, 10, 15, 20, r.accruedDays, r.unusedDays];
    var picked = [];
    for (var i = 0; i < wanted.length; i++) {
      var d = wanted[i];
      if (d >= 1 && d <= 30 && picked.indexOf(d) < 0) picked.push(d);
    }
    picked.sort(function (a, b) { return a - b; });
    var html = [];
    for (var k = 0; k < picked.length; k++) {
      var dd = picked[k];
      var cls = dd === r.unusedDays ? ' class="is-highlight"' : '';
      html.push('<tr' + cls + '><td>' + dd + '일' + (dd === r.unusedDays ? ' (선택)' : '') + '</td><td>' + UI.escape(wonText(r.dailyWageWon * dd)) + '</td></tr>');
    }
    return html.join('');
  }

  function applyModeUi() {
    var mode = currentMode();
    var mf = $('al-monthly-field');
    var df = $('al-daily-field');
    if (mf) mf.hidden = mode !== 'monthly';
    if (df) df.hidden = mode !== 'daily';
  }

  function clearOutputs() {
    UI.text('out-al-hero-label', '예상 연차수당 (세전)');
    UI.text('out-al-hero', '—');
    UI.text('out-al-hero-sub', '입사일·기준일과 월 통상임금(또는 일급)을 넣으면 발생 연차와 예상 연차수당을 계산합니다.');
    ['out-al-accrued', 'out-al-unused', 'out-al-used', 'out-al-daily', 'out-al-hourly', 'out-al-next-date', 'out-al-next-days', 'out-al-service']
      .forEach(function (id) { UI.text(id, '—'); });
    UI.html('al-calc-body', '');
    UI.html('al-leave-body', '');
    UI.html('al-days-body', '');
    UI.text('al-period-note', '');
    UI.text('al-note', '입사일·기준일과 월 통상임금(또는 일급)을 넣으면 입사일 기준 발생 연차 일수와 미사용 연차수당을 바로 계산합니다.');
  }

  function invalidNote(r) {
    if (r.reason === 'order') return '기준일이 입사일보다 앞서 있습니다. 기준일을 입사일 이후 날짜로 바꿔 주세요.';
    if (r.reason === 'date') return '입사일과 기준일을 YYYY-MM-DD 형식으로 넣어 주세요.';
    return '월 통상임금(또는 일급)을 0원보다 크게 입력하면 1일 통상임금과 연차수당을 계산합니다.';
  }

  function render() {
    var input = readInput();
    var r = Calc.annualLeavePayCalc(input);
    last = r;
    applyModeUi();
    setVerdictBadge(r);

    if (!r.valid) {
      clearOutputs();
      UI.text('al-note', invalidNote(r));
      var invWarn = [];
      if (r.reason === 'order') invWarn.push('기준일이 입사일보다 앞서 있습니다.');
      if (r.reason === 'date') invWarn.push('입사일·기준일 형식이 올바르지 않습니다.');
      if (r.reason === 'wage') invWarn.push('월 통상임금(또는 일급)이 0원입니다.');
      listWarnings('al-warning', invWarn);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-al-hero-label', '예상 연차수당 (세전)');
    UI.text('out-al-hero', wonText(r.annualLeavePay));
    UI.text('out-al-hero-sub', '발생 ' + dayText(r.accruedDays) + ' 중 미사용 ' + dayText(r.unusedDays) + ' · 1일 통상임금 ' + wonText(r.dailyWageWon) +
      ' · ' + (r.firstYear ? '입사 1년 미만' : '입사 ' + r.anniversaryCount + '년차') + ' (' + r.hire + ' 입사)');
    UI.text('out-al-accrued', dayText(r.accruedDays));
    UI.text('out-al-unused', dayText(r.unusedDays));
    UI.text('out-al-used', dayText(r.usedDays));
    UI.text('out-al-daily', wonText(r.dailyWageWon));
    UI.text('out-al-hourly', wonText(r.hourlyWageWon));
    UI.text('out-al-next-date', r.nextAccrualDate);
    UI.text('out-al-next-days', dayText(r.nextAccrualDays));
    UI.text('out-al-service', serviceLabel(r));

    UI.html('al-calc-body', calcBodyHtml(r));
    UI.html('al-leave-body', leaveBodyHtml(r));
    UI.html('al-days-body', daysBodyHtml(r));
    UI.text('al-period-note', '이번 연차연도 ' + r.periodStart + ' ~ ' + r.periodEnd + ' · 다음 발생일 ' + r.nextAccrualDate + ' (' + dayText(r.nextAccrualDays) + ')');
    UI.text('al-note', buildNote(r));
    listWarnings('al-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '입사 ' + r.hire + ' · 기준일 ' + r.base + ' · ' + r.accruedDays + '일 발생 · 미사용 ' + r.unusedDays +
      '일 · 1일 통상임금 ' + wonText(r.dailyWageWon);
    lastSummary =
      '[세후지갑 연차수당 · 미사용 연차 보상금]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + r.verdictLabel + '\n' +
      '· 발생 연차: ' + dayText(r.accruedDays) + ' (' + r.periodStart + ' ~ ' + r.periodEnd + ')\n' +
      '· 미사용 ' + dayText(r.unusedDays) + ' / 사용 ' + dayText(r.usedDays) + '\n' +
      '· 통상시급: ' + wonText(r.hourlyWageWon) + ' · 1일 통상임금: ' + wonText(r.dailyWageWon) + '\n' +
      '· 예상 연차수당(세전): ' + wonText(r.annualLeavePay);

    lastCard = {
      title: '연차수당 · 미사용 연차 보상금',
      subtitle: cond,
      headline: {
        label: '예상 연차수당 (세전)',
        value: wonText(r.annualLeavePay),
        sub: '발생 ' + dayText(r.accruedDays) + ' 중 미사용 ' + dayText(r.unusedDays) + ' · 1일 통상임금 ' + wonText(r.dailyWageWon)
      },
      rows: [
        { label: '발생 연차', value: dayText(r.accruedDays) },
        { label: '미사용 연차', value: dayText(r.unusedDays) },
        { label: '1일 통상임금', value: wonText(r.dailyWageWon) },
        { label: '통상시급', value: wonText(r.hourlyWageWon) },
        { label: '연차연도', value: r.periodStart + ' ~ ' + r.periodEnd },
        { label: '다음 발생일', value: r.nextAccrualDate + ' (' + dayText(r.nextAccrualDays) + ')' }
      ],
      notes: [
        '근로기준법 제60조 — 1년 미만 월 개근 시 1일(최대 11일), 1년 이상 15일, 3년 이상 매 2년 1일 가산(최대 25일).',
        '월급제 주 40시간제는 월 통상임금 ÷ 209시간 × 1일 소정근로시간으로 1일 통상임금을 계산했습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('al-form')) return;

    UI.bindNumberInput($('al-monthly'), render);
    UI.bindNumberInput($('al-daily'), render);
    UI.bindNumberInput($('al-month-hours'), render);
    UI.bindDecimalInput($('al-hours'), render);
    UI.bindDecimalInput($('al-unused'), render);

    ['al-hire', 'al-base', 'al-promote', 'al-quit'].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener('input', render);
        el.addEventListener('change', render);
      }
    });

    var form = $('al-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    MODE_RADIOS.concat(SIZE_RADIOS).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    var btnFull = $('al-btn-full');
    if (btnFull) {
      btnFull.addEventListener('click', function () {
        var r0 = Calc.annualLeavePayCalc(readInput());
        if (r0.valid && $('al-unused')) {
          $('al-unused').value = String(r0.accruedDays);
          render();
        }
      });
    }

    if (SHARE) {
      SHARE.init({
        page: 'annual-leave-pay.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-annual-leave-pay-' + SHARE.stamp() + '.png'; },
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
