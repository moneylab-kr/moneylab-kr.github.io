/* =========================================================
   이사·퇴거 정산 & 장기수선충당금 반환 계산기 (moveout-settlement.html) — 39차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.moveoutCalc 로만 합니다.
   - 장기수선충당금 반환 = 월 부과액 × 거주 개월(또는 입주일~퇴거일 월할)
     근거: 공동주택관리법 제30조(소유자 징수)·시행령 제31조 제8항(소유자 반환)·제9항(납부확인서)
   - 퇴거월 관리비 일할 = (당월 관리비 − [충당금 제외]) × 거주일수 ÷ 당월 총일수
     + 퇴거일 전기·도시가스·수도 검침 정산금
   - 최종 실수령액 = 보증금 + 장기수선충당금 반환 − 미납 월세·공과금 − 수선 합의금 − 퇴거일 정산
   - 보증금 반환 지연 참고 이자 = 실수령액 × 연 5%(민법 제379조)·6%(상법 제54조)·12%(소송촉진법) × 지연일수 ÷ 365
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function strVal(id) { return $(id) ? String($(id).value == null ? '' : $(id).value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var PRESET_BUTTONS = [
    ['mo-preset-apt2y', 'apt2y'],
    ['mo-preset-apt4y', 'apt4y'],
    ['mo-preset-officetel', 'officetel'],
    ['mo-preset-delay', 'delay']
  ];

  function validType(v) { return (v === 'officetel' || v === 'house') ? v : 'apartment'; }
  function validMode(v) { return v === 'dates' ? 'dates' : 'months'; }
  function validRate(v) { return (v === 'commercial' || v === 'litigation') ? v : 'civil'; }
  function validDate(v) { var s = String(v == null ? '' : v).trim(); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; }

  function currentInput() {
    return {
      type: validType(strVal('mo-type')),
      mode: validMode(strVal('mo-mode')),
      months: val('mo-months'),
      join: validDate(strVal('mo-join')),
      leave: validDate(strVal('mo-leave')),
      monthly: val('mo-monthly'),
      deposit: val('mo-deposit'),
      monthlyFee: val('mo-monthly-fee'),
      stayDays: val('mo-stay-days'),
      monthDays: val('mo-month-days'),
      excludeLsc: isChecked('mo-exclude-lsc'),
      elec: val('mo-elec'),
      gas: val('mo-gas'),
      water: val('mo-water'),
      unpaidRent: val('mo-unpaid-rent'),
      unpaidUtil: val('mo-unpaid-util'),
      repair: val('mo-repair'),
      agreed: validDate(strVal('mo-agreed')),
      paid: validDate(strVal('mo-paid')),
      rate: validRate(strVal('mo-rate'))
    };
  }

  function roundStr(n, digits) {
    var p = Math.pow(10, digits);
    var v = Math.round(UI.parse(String(n)) * p) / p;
    return String(v);
  }

  function contextParams() {
    var r = Calc.moveoutCalc(currentInput());
    return {
      type: r.type,
      mode: r.mode,
      months: roundStr(r.months, 2),
      join: validDate(strVal('mo-join')),
      leave: validDate(strVal('mo-leave')),
      monthly: String(Math.round(UI.parse(strVal('mo-monthly')) || 0)),
      deposit: String(Math.round(UI.parse(strVal('mo-deposit')) || 0)),
      fee: String(Math.round(r.mgmt)),
      stay: String(r.stayDays),
      mdays: String(r.monthDays),
      excl: r.lscExcluded > 0 || isChecked('mo-exclude-lsc') ? '1' : '0',
      elec: String(Math.round(r.elec)),
      gas: String(Math.round(r.gas)),
      water: String(Math.round(r.water)),
      rent: String(r.unpaidRent),
      util: String(r.unpaidUtil),
      repair: String(r.repair),
      agreed: validDate(strVal('mo-agreed')),
      paid: validDate(strVal('mo-paid')),
      rate: r.rateKey
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.type === 'apartment' || q.type === 'officetel' || q.type === 'house') { if ($('mo-type')) { $('mo-type').value = q.type; applied = true; } }
    if (q.mode === 'months' || q.mode === 'dates') { if ($('mo-mode')) { $('mo-mode').value = q.mode; applied = true; } }
    if (q.rate === 'civil' || q.rate === 'commercial' || q.rate === 'litigation') { if ($('mo-rate')) { $('mo-rate').value = q.rate; applied = true; } }
    if (q.months != null && q.months !== '') { var mo = UI.parse(q.months); if (isFinite(mo) && mo >= 0 && mo <= 1200 && $('mo-months')) { $('mo-months').value = String(Math.round(mo * 100) / 100); applied = true; } }
    if (q.join != null && /^\d{4}-\d{2}-\d{2}$/.test(String(q.join)) && $('mo-join')) { $('mo-join').value = String(q.join); applied = true; }
    if (q.leave != null && /^\d{4}-\d{2}-\d{2}$/.test(String(q.leave)) && $('mo-leave')) { $('mo-leave').value = String(q.leave); applied = true; }
    var numKeys = [
      ['monthly', 'mo-monthly', 0, 10000000], ['deposit', 'mo-deposit', 0, 100000000000000],
      ['fee', 'mo-monthly-fee', 0, 100000000], ['stay', 'mo-stay-days', 0, 31], ['mdays', 'mo-month-days', 1, 31],
      ['elec', 'mo-elec', 0, 100000000], ['gas', 'mo-gas', 0, 100000000], ['water', 'mo-water', 0, 100000000],
      ['rent', 'mo-unpaid-rent', 0, 1000000000], ['util', 'mo-unpaid-util', 0, 1000000000], ['repair', 'mo-repair', 0, 1000000000]
    ];
    for (var i = 0; i < numKeys.length; i++) {
      var k = numKeys[i][0], id = numKeys[i][1], lo = numKeys[i][2], hi = numKeys[i][3];
      if (q[k] != null && q[k] !== '') {
        var v = UI.parse(q[k]);
        if (isFinite(v) && v >= lo && v <= hi && $(id)) {
          $(id).value = (id === 'mo-stay-days' || id === 'mo-month-days') ? String(Math.round(v)) : UI.won(v);
          applied = true;
        }
      }
    }
    if (q.excl != null) { if ($('mo-exclude-lsc')) { $('mo-exclude-lsc').checked = (String(q.excl) === '1' || String(q.excl) === 'true'); applied = true; } }
    if (q.agreed != null) { if ($('mo-agreed')) { $('mo-agreed').value = /^\d{4}-\d{2}-\d{2}$/.test(String(q.agreed)) ? String(q.agreed) : ''; applied = true; } }
    if (q.paid != null) { if ($('mo-paid')) { $('mo-paid').value = /^\d{4}-\d{2}-\d{2}$/.test(String(q.paid)) ? String(q.paid) : ''; applied = true; } }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function num1(n) {
    var v = Math.round(n * 10) / 10;
    var parts = String(v).split('.');
    var head = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.length > 1 ? head + '.' + parts[1] : head;
  }
  function num2(n) {
    var v = Math.round(n * 100) / 100;
    var parts = String(v).split('.');
    var head = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.length > 1 ? head + '.' + parts[1] : head;
  }
  function periodTextOf(r) {
    if (!r.valid) return '—';
    if (r.mode === 'dates') return UI.won(r.days) + '일 · 월할 ' + num2(r.months) + '개월';
    return num1(r.months) + '개월';
  }
  function stayTextOf(r) { return UI.won(r.stayDays) + '일 / ' + UI.won(r.monthDays) + '일'; }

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
      if (r) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : (r.verdictKey === 'over' ? 'badge--over' : 'badge--warn'));
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function syncVisibility() {
    var mode = validMode(strVal('mo-mode'));
    if ($('mo-months-wrap')) $('mo-months-wrap').hidden = mode !== 'months';
    if ($('mo-dates-wrap')) $('mo-dates-wrap').hidden = mode !== 'dates';
  }

  function heroLabelOf(r) {
    return '최종 실수령액 (보증금 + 충당금 반환 − 공제)';
  }

  function heroSubOf(r) {
    if (!r.valid) return '입주일·퇴거일을 확인하면 바로 계산합니다.';
    var s = '보증금 ' + wonText(r.deposit) + ' + 장기수선충당금 ' + wonText(r.lsc) + ' − 공제 ' + wonText(r.deductions);
    if (r.delayDays > 0) s += ' · 지연 ' + UI.won(r.delayDays) + '일 ' + r.rateLabel;
    return s;
  }

  function accentLabelOf(r) {
    var s = '지연이자 포함 참고 청구액';
    if (r.delayDays > 0) s += ' (지연 ' + UI.won(r.delayDays) + '일 · ' + r.rateLabel + ')';
    return s;
  }

  function noteTextOf(r) {
    if (!r.valid) {
      return '입주일·퇴거일을 올바르게 입력하면 장기수선충당금 반환액·퇴거일 정산·최종 실수령액을 계산합니다. 공동주택관리법 제30조·시행령 제31조 제8항 기준입니다.';
    }
    var head;
    if (r.mode === 'dates') {
      head = '거주 ' + UI.won(r.days) + '일(' + UI.escape(strVal('mo-join')) + '~' + UI.escape(strVal('mo-leave')) + ') → 월할 ' + num2(r.months) + '개월';
      if (r.remDays > 0) head += '(정수 ' + UI.won(r.fullMonths) + '개월 + ' + UI.won(r.remDays) + '/' + UI.won(r.remMonthDays) + '개월)';
    } else {
      head = '거주 ' + num1(r.months) + '개월';
    }
    var s = head + ' × 월 장기수선충당금 ' + wonText(r.monthly) + ' = ' + wonText(r.lsc) +
      ' · 보증금 ' + wonText(r.deposit) + ' + 충당금 ' + wonText(r.lsc) + ' − 공제 ' + wonText(r.deductions) +
      '(퇴거일 정산 ' + wonText(r.settle) + ' + 미납 ' + wonText(r.unpaidRent + r.unpaidUtil) + ' + 수선 ' + wonText(r.repair) + ')' +
      ' = 최종 실수령액 ' + wonText(r.net);
    if (r.mgmt > 0) {
      s += ' · 퇴거월 관리비 ' + (r.lscExcluded > 0 ? '(충당금 ' + wonText(r.lscExcluded) + ' 제외) ' : '') + wonText(r.mgmtBase) +
        ' × ' + UI.won(r.stayDays) + '/' + UI.won(r.monthDays) + '일 = ' + wonText(r.mgmtProrated);
      if (r.utils > 0) s += ' + 검침 공과금 ' + wonText(r.utils) + '(전기 ' + wonText(r.elec) + '·가스 ' + wonText(r.gas) + '·수도 ' + wonText(r.water) + ')';
    } else if (r.utils > 0) {
      s += ' · 검침 공과금 ' + wonText(r.utils) + '(전기 ' + wonText(r.elec) + '·가스 ' + wonText(r.gas) + '·수도 ' + wonText(r.water) + ')';
    }
    if (r.delayDays > 0) {
      s += ' · 지연 ' + UI.won(r.delayDays) + '일 × ' + r.rateLabel + ' = ' + wonText(r.interest) + '(실수령액 기준 365일)';
    } else {
      s += ' · 지연이자 0원(반환 약정일 미입력 또는 지연 없음)';
    }
    s += ' · 주택 유형: ' + r.typeLabel + ' · 근거: ' + r.typeLaw +
      ' · 이율: 민법 제379조 연 5%·상법 제54조 연 6%·소송촉진법 제3조 연 12% · 소멸시효 민법 제162조 10년' +
      ' · ' + r.asOf + ' 기준 참고용 추정치이며 법률 자문이 아닙니다.';
    return s;
  }

  function periodRows(r) {
    var out = [], i, p, t;
    for (i = 0; i < r.periodTable.length; i++) {
      p = r.periodTable[i];
      t = p.months === 120 ? '10년 (120개월)' : (p.months / 12) + '년 (' + p.months + '개월)';
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td>' + p.years + '년 (' + p.months + '개월)</td>' +
        '<td class="is-num">' + p.months + '개월</td><td class="is-num">' + wonText(p.amount) + '</td></tr>');
    }
    return out.join('');
  }

  function delayRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.delayTable.length; i++) {
      p = r.delayTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td class="is-num">' + p.days + '일</td>' +
        '<td class="is-num">' + doneText(p.civil) + '</td><td class="is-num">' + doneText(p.commercial) + '</td>' +
        '<td class="is-num">' + doneText(p.litigation) + '</td></tr>');
    }
    return out.join('');
  }
  function doneText(n) { return wonText(n); }

  function presetRows(r) {
    var out = [], i, p, cond, dly;
    for (i = 0; i < r.presetTable.length; i++) {
      p = r.presetTable[i];
      cond = p.typeLabel + ' · ' + p.months + '개월 · 월 ' + wonText(p.monthly) + ' · 보증금 ' + wonText(p.deposit);
      dly = p.delayDays > 0 ? wonText(p.interest) + ' (' + p.delayDays + '일 · 연 ' + p.ratePct + '%)' : '0원';
      out.push('<tr><td>' + UI.escape(p.label) + '</td><td>' + UI.escape(cond) + '</td>' +
        '<td class="is-num">' + wonText(p.lsc) + '</td><td class="is-num">' + wonText(p.net) + '</td>' +
        '<td class="is-num">' + dly + '</td></tr>');
    }
    return out.join('');
  }

  function render() {
    syncVisibility();
    var r = Calc.moveoutCalc(currentInput());
    last = r;
    setBadge('out-mo-verdict', r);
    UI.text('out-mo-hero-label', heroLabelOf(r));
    UI.text('out-mo-hero', r.valid ? wonText(r.net) : '—');
    UI.text('out-mo-hero-sub', heroSubOf(r));
    UI.text('out-mo-period', periodTextOf(r));
    UI.text('out-mo-monthly', wonText(r.monthly));
    UI.text('out-mo-lsc', wonText(r.lsc));
    UI.text('out-mo-fee', wonText(r.mgmtProrated));
    UI.text('out-mo-utils', wonText(r.utils));
    UI.text('out-mo-settle', wonText(r.settle));
    UI.text('out-mo-unpaid', wonText(r.unpaidRent + r.unpaidUtil));
    UI.text('out-mo-repair', wonText(r.repair));
    UI.text('out-mo-deduct', wonText(r.deductions));
    UI.text('out-mo-gross', wonText(r.gross));
    UI.text('out-mo-delay', r.delayDays > 0 ? UI.won(r.delayDays) + '일' : '0일');
    UI.text('out-mo-interest', wonText(r.interest));
    UI.text('out-mo-accent-label', accentLabelOf(r));
    UI.text('out-mo-accent', wonText(r.totalClaim));
    UI.html('mo-period-body', periodRows(r));
    UI.html('mo-delay-body', delayRows(r));
    UI.html('mo-preset-body', presetRows(r));
    UI.text('out-mo-note', noteTextOf(r));
    listWarnings('mo-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r) { lastSummary = ''; lastCard = null; return; }
    var cond = r.typeLabel + ' · ' + (r.mode === 'dates' ? ('거주 ' + r.days + '일 · 월할 ' + num2(r.months) + '개월') : (num1(r.months) + '개월')) +
      ' · 월 ' + wonText(r.monthly) + ' · 보증금 ' + wonText(r.deposit) +
      (r.delayDays > 0 ? ' · 지연 ' + r.delayDays + '일(' + r.rateLabel + ')' : '');
    lastSummary =
      '[세후지갑 이사·퇴거 정산]\n' +
      '조건: ' + cond + '\n' +
      '· 장기수선충당금 반환: ' + wonText(r.lsc) + ' (' + num2(r.months) + '개월 × ' + wonText(r.monthly) + ')\n' +
      '· 퇴거일 정산(관리비 일할 ' + (r.lscExcluded > 0 ? '충당금 제외 ' : '') + wonText(r.mgmtProrated) + ' + 전기·가스·수도 ' + wonText(r.utils) + '): ' + wonText(r.settle) + '\n' +
      '· 미납 월세·공과금: ' + wonText(r.unpaidRent + r.unpaidUtil) + ' · 수선 합의금: ' + wonText(r.repair) + '\n' +
      '· 공제 합계: ' + wonText(r.deductions) + '\n' +
      '· 보증금 + 충당금: ' + wonText(r.gross) + '\n' +
      '· 최종 실수령액: ' + wonText(r.net) + '\n' +
      (r.delayDays > 0 ? '· 지연 반환 참고 이자(' + r.rateLabel + ', ' + r.delayDays + '일): ' + wonText(r.interest) + ' → 참고 청구액 ' + wonText(r.totalClaim) + '\n' : '· 지연 반환 이자: 0원\n') +
      '· 근거: ' + r.typeLaw + ' · ' + r.asOf + ' 기준 (법률 자문 아님)';
    lastCard = {
      title: '이사·퇴거 정산',
      subtitle: cond,
      headline: { label: '최종 실수령액', value: wonText(r.net), sub: heroSubOf(r) },
      rows: [
        { label: '장기수선충당금 반환', value: wonText(r.lsc) },
        { label: '보증금', value: wonText(r.deposit) },
        { label: '공제 합계', value: wonText(r.deductions) },
        { label: '지연 반환 참고 이자', value: wonText(r.interest) },
        { label: '지연이자 포함 참고 청구액', value: wonText(r.totalClaim) }
      ],
      notes: [
        '공동주택관리법 제30조·시행령 제31조 제8항 · 퇴거일 정산 = 관리비 일할 + 전기·가스·수도 검침',
        r.typeLaw + ' · ' + r.asOf + ' · 참고용 추정치입니다(법률 자문 아님).'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(p) {
    if ($('mo-type')) $('mo-type').value = p.type;
    if ($('mo-mode')) $('mo-mode').value = 'months';
    if ($('mo-months')) $('mo-months').value = String(p.months);
    if ($('mo-monthly')) $('mo-monthly').value = UI.won(p.monthly);
    if ($('mo-deposit')) $('mo-deposit').value = UI.won(p.deposit);
    if ($('mo-monthly-fee')) $('mo-monthly-fee').value = '0';
    if ($('mo-stay-days')) $('mo-stay-days').value = '15';
    if ($('mo-month-days')) $('mo-month-days').value = '31';
    if ($('mo-exclude-lsc')) $('mo-exclude-lsc').checked = true;
    if ($('mo-elec')) $('mo-elec').value = '0';
    if ($('mo-gas')) $('mo-gas').value = '0';
    if ($('mo-water')) $('mo-water').value = '0';
    if ($('mo-unpaid-rent')) $('mo-unpaid-rent').value = '0';
    if ($('mo-unpaid-util')) $('mo-unpaid-util').value = '0';
    if ($('mo-repair')) $('mo-repair').value = '0';
    if ($('mo-agreed')) $('mo-agreed').value = p.agreed || '';
    if ($('mo-paid')) $('mo-paid').value = p.paid || '';
    if ($('mo-rate')) $('mo-rate').value = p.rate || 'civil';
    if ($('mo-join')) $('mo-join').value = '2024-12-01';
    if ($('mo-leave')) $('mo-leave').value = '2026-12-01';
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('mo-form');
    if (!form) return;

    var numIds = ['mo-months', 'mo-monthly', 'mo-deposit', 'mo-monthly-fee', 'mo-stay-days', 'mo-month-days',
      'mo-elec', 'mo-gas', 'mo-water', 'mo-unpaid-rent', 'mo-unpaid-util', 'mo-repair'];
    for (var i = 0; i < numIds.length; i++) {
      if ($(numIds[i])) UI.bindNumberInput($(numIds[i]), render);
    }
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    var presets = Calc.MOVEOUT.presets;
    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (!btn) return;
      btn.addEventListener('click', function () {
        for (var j = 0; j < presets.length; j++) { if (presets[j].key === pair[1]) applyPreset(presets[j]); }
      });
    });

    if ($('mo-mode') && $('mo-mode').addEventListener) {
      $('mo-mode').addEventListener('change', function () {
        if (validMode(strVal('mo-mode')) === 'dates') {
          if ($('mo-months-wrap')) $('mo-months-wrap').hidden = true;
          if ($('mo-dates-wrap')) $('mo-dates-wrap').hidden = false;
        }
      });
    }

    if (SHARE) {
      SHARE.init({
        page: 'moveout-settlement.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-moveout-settlement-' + SHARE.stamp() + '.png'; },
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
