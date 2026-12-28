/* =========================================================
   공휴일·휴일근로수당 계산기 (holiday-pay.html) — 31차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.holidayPayCalc 로만 합니다.
   - 2027 공휴일·대체공휴일 24일(평일 15일) · 3일 이상 연휴 10번(우주항공청 2027년 월력요항)
   - ① 급여 유형: 시급·일급제 / 월급제(월 통상임금 ÷ 209)
   - ② 공휴일 근무시간(최대 24시간, 8시간 초과는 200%)
   - ③ 상시 5인 이상 / 5인 미만
   - 결과: 유급휴일수당 100% · 휴일근무 150%·200% · 가산 50%·100% · 시급제 총액 / 월급제 추가분
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function strVal(id) { return $(id) ? String($(id).value == null ? '' : $(id).value) : ''; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var PRESET_BUTTONS = [
    ['hp-preset-minwage', 'minwage'],
    ['hp-preset-office', 'office'],
    ['hp-preset-over', 'over'],
    ['hp-preset-small', 'small']
  ];

  function validPayType(v) { return v === 'monthly' ? 'monthly' : 'hourly'; }
  function validSize(v) { return v === 'small' ? 'small' : 'five'; }

  function currentInput() {
    return {
      payType: validPayType(strVal('hp-paytype')),
      wage: val('hp-wage'),
      hours: val('hp-hours'),
      dailyHours: val('hp-daily') || 8,
      size: validSize(strVal('hp-size'))
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      payType: i.payType,
      wage: String(Math.round(i.wage)),
      hours: String(i.hours),
      dailyHours: String(i.dailyHours),
      size: i.size
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.payType && $('hp-paytype')) {
      if (q.payType === 'hourly' || q.payType === 'monthly') { $('hp-paytype').value = q.payType; applied = true; }
    }
    if (q.wage != null && q.wage !== '') {
      var w = UI.parse(q.wage);
      if (isFinite(w) && w >= 0 && $('hp-wage')) { $('hp-wage').value = UI.won(w); applied = true; }
    }
    if (q.hours != null && q.hours !== '') {
      var h = UI.parse(q.hours);
      if (isFinite(h) && h >= 0 && $('hp-hours')) { $('hp-hours').value = String(h); applied = true; }
    }
    if (q.dailyHours != null && q.dailyHours !== '') {
      var d = String(Math.round(UI.parse(q.dailyHours)));
      if ((d === '4' || d === '6' || d === '8') && $('hp-daily')) { $('hp-daily').value = d; applied = true; }
    }
    if (q.size && $('hp-size')) {
      if (q.size === 'five' || q.size === 'small') { $('hp-size').value = q.size; applied = true; }
    }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }

  function hoursText(n) {
    var v = Math.round(n * 100) / 100;
    return String(v) + '시간';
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

  function setBadge(id, r) {
    var el = $(id);
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : 'badge--warn');
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function hoursRows(r) {
    var out = [];
    for (var i = 0; i < r.hoursTable.length; i++) {
      var p = r.hoursTable[i];
      var cls = p.isCurrent ? ' class="is-highlight"' : '';
      out.push('<tr' + cls + '><td>' + hoursText(p.hours) + '</td><td class="is-num">' + wonText(p.workTotal) +
        '</td><td class="is-num">' + wonText(p.premium) + '</td><td class="is-num">' + wonText(p.hourlyTotal) +
        '</td><td class="is-num">' + wonText(p.monthlyExtra) + '</td></tr>');
    }
    return out.join('');
  }

  function wageRows(r) {
    var out = [];
    for (var i = 0; i < r.wageTable.length; i++) {
      var p = r.wageTable[i];
      var cls = p.isCurrent ? ' class="is-highlight"' : '';
      out.push('<tr' + cls + '><td>' + wonText(p.wage) + '</td><td class="is-num">' + wonText(p.workTotal) +
        '</td><td class="is-num">' + wonText(p.premium) + '</td><td class="is-num">' + wonText(p.holidayPaid) +
        '</td><td class="is-num">' + wonText(p.hourlyTotal) + '</td></tr>');
    }
    return out.join('');
  }

  function heroLabelOf(r) {
    if (!r.valid) return '공휴일 근무 수당';
    if (!r.isFive) return '5인 미만 · 법정 휴일가산수당';
    if (r.payType === 'monthly') return '공휴일 ' + hoursText(r.hours) + ' 근무 시 월급 외 추가 (월급제)';
    return '공휴일 ' + hoursText(r.hours) + ' 근무 시 총 수령액 (시급제)';
  }

  function heroSubOf(r) {
    if (!r.valid) return '임금과 공휴일 근무시간을 입력하면 바로 계산합니다.';
    if (!r.isFive) return '법정 유급휴일·가산 없음 · 근로계약으로 정한 경우 통상시급 × 근무시간 = ' + wonText(r.contractRef);
    if (r.payType === 'monthly') {
      return '가산수당만 · ' + (r.h2 > 0 ? '8시간 이내 50% + 초과 100%' : '8시간 이내 50%') +
        ' · 통상시급 ' + wonText(r.hourly) + ' (월급 ÷ 209시간)';
    }
    return '유급휴일수당 ' + wonText(r.holidayPaid) + ' + 휴일근무 ' + wonText(r.workTotal) + ' (' +
      (r.h2 > 0 ? '8시간 이내 150%·초과 200%' : '8시간 이내 150%') + ')';
  }

  function noteTextOf(r) {
    if (!r.valid) {
      return '시급(월급)과 공휴일 근무시간을 입력하면 2027 공휴일 기준 휴일근무 수당을 계산합니다.';
    }
    var parts = [];
    parts.push('통상시급 ' + wonText(r.hourly) + (r.payType === 'monthly' ? ' (월급 ' + wonText(r.wage) + ' ÷ 209시간)' : ''));
    parts.push('1일 소정근로시간 ' + r.dailyHours + '시간');
    if (!r.isFive) parts.push('상시 5인 미만 — 법정 유급휴일·가산 없음 · 근로계약으로 정한 경우 참고 ' + wonText(r.contractRef));
    else parts.push(r.guideNote);
    parts.push('근거: ' + Calc.HOLIDAY_PAY.lawNote + ' · 2027년 월력요항(우주항공청, 2026-06-29) · 2027 최저임금 10,700원(고용노동부 고시 제2026-60호) · 참고용 추정치입니다.');
    return parts.join(' · ');
  }

  function render() {
    var r = Calc.holidayPayCalc(currentInput());
    last = r;
    if ($('hp-wage-label')) $('hp-wage-label').textContent = r.payType === 'monthly' ? '월 통상임금 (월급)' : '통상시급';
    if ($('hp-wage-chips-hourly')) $('hp-wage-chips-hourly').hidden = (r.payType !== 'hourly');
    if ($('hp-wage-chips-monthly')) $('hp-wage-chips-monthly').hidden = (r.payType !== 'monthly');
    setBadge('out-hp-verdict', r);
    UI.text('out-hp-hero-label', heroLabelOf(r));
    UI.text('out-hp-hero', r.valid ? wonText(r.total) : '—');
    UI.text('out-hp-hero-sub', heroSubOf(r));
    UI.text('out-hp-hourly', r.valid ? wonText(r.hourly) : '—');
    UI.text('out-hp-holiday-paid', r.valid ? wonText(r.holidayPaid) : '—');
    UI.text('out-hp-work-base', r.valid ? wonText(r.workBase) : '—');
    UI.text('out-hp-premium1', r.valid ? wonText(r.premium1) : '—');
    UI.text('out-hp-premium2', r.valid ? wonText(r.premium2) : '—');
    UI.text('out-hp-work-total', r.valid ? wonText(r.workTotal) : '—');
    UI.text('out-hp-accent-label', !r.isFive ? '5인 미만 · 법정 가산수당'
      : (r.payType === 'monthly' ? '월급제 월급 외 추가 (가산만)' : '시급제 총 수령액 (유급휴일 포함)'));
    UI.text('out-hp-accent', r.valid ? wonText(r.total) : '—');
    UI.html('hp-hours-body', hoursRows(r));
    UI.html('hp-wage-body', wageRows(r));
    UI.text('out-hp-note', noteTextOf(r));
    listWarnings('hp-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = (r.payType === 'monthly' ? '월급제 월 ' + wonText(r.wage) : '시급제 시급 ' + wonText(r.wage)) +
      ' · 공휴일 ' + hoursText(r.hours) + ' 근무 · ' + (r.isFive ? '상시 5인 이상' : '상시 5인 미만') +
      ' · 1일 소정 ' + r.dailyHours + '시간';
    lastSummary =
      '[세후지갑 공휴일·휴일근로수당]\n' +
      '조건: ' + cond + '\n' +
      '· 통상시급: ' + wonText(r.hourly) + '\n' +
      '· 유급휴일수당(100%): ' + wonText(r.holidayPaid) + '\n' +
      '· 휴일근무 150%·200% 합계: ' + wonText(r.workTotal) + ' (8시간 이내 가산 ' + wonText(r.premium1) + ', 초과 가산 ' + wonText(r.premium2) + ')\n' +
      '· ' + heroLabelOf(r) + ': ' + wonText(r.total) + '\n' +
      '· ' + (r.isFive ? (r.payType === 'monthly' ? '월급제 월급 외 추가 ' + wonText(r.monthlyExtra) + ' / 시급제 총액 ' + wonText(r.hourlyTotal)
        : '시급제 총액 ' + wonText(r.hourlyTotal) + ' / 월급제 추가 ' + wonText(r.monthlyExtra)) : '5인 미만 — 법정 가산 없음, 계약 시 참고 ' + wonText(r.contractRef)) + '\n' +
      '· 근거: ' + Calc.HOLIDAY_PAY.lawNote + ' · 2027년 월력요항(우주항공청, 2026-06-29)';
    lastCard = {
      title: '공휴일·휴일근로수당',
      subtitle: cond,
      headline: { label: heroLabelOf(r), value: wonText(r.total), sub: heroSubOf(r) },
      rows: [
        { label: '통상시급', value: wonText(r.hourly) },
        { label: '유급휴일수당 (100%)', value: wonText(r.holidayPaid) },
        { label: '휴일근무 합계 (150%·200%)', value: wonText(r.workTotal) },
        { label: '가산수당 (50%·100%)', value: wonText(r.monthlyExtra) },
        { label: '시급제 총액 (유급휴일 포함)', value: wonText(r.hourlyTotal) }
      ],
      notes: [
        '1일 소정근로시간 ' + r.dailyHours + '시간 · ' + (r.isFive ? '상시 5인 이상' : '상시 5인 미만'),
        Calc.HOLIDAY_PAY.lawNote + ' · 2027년 월력요항(우주항공청, 2026-06-29) · 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(key) {
    var list = Calc.HOLIDAY_PAY.presets, p = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) { p = list[i]; break; }
    }
    if (!p) return;
    if ($('hp-paytype')) $('hp-paytype').value = p.payType;
    if ($('hp-wage')) $('hp-wage').value = UI.won(p.wage);
    if ($('hp-hours')) $('hp-hours').value = String(p.hours);
    if ($('hp-daily')) $('hp-daily').value = String(p.dailyHours);
    if ($('hp-size')) $('hp-size').value = p.size;
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('hp-form');
    if (!form) return;

    if ($('hp-wage')) UI.bindNumberInput($('hp-wage'), render);
    if ($('hp-hours')) UI.bindDecimalInput($('hp-hours'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    if ($('hp-paytype')) {
      $('hp-paytype').addEventListener('change', function () {
        var t = validPayType($('hp-paytype').value);
        var w = val('hp-wage');
        if (t === 'monthly' && w === 10700) $('hp-wage').value = UI.won(3000000);
        else if (t === 'hourly' && w === 3000000) $('hp-wage').value = UI.won(10700);
        render();
      });
    }

    if (SHARE) {
      SHARE.init({
        page: 'holiday-pay.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-holiday-pay-' + SHARE.stamp() + '.png'; },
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
