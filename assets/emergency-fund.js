/* =========================================================
   비상금·생활비 버팀목 계산기 (emergency-fund.html) — 29차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.emergencyFundCalc 로만 합니다.
   - ① 월 필수 생활비 5항목(주거비·식비·생필품·교통·통신·보험·의료·교육·대출·카드 상환) 합
   - ② 소득 유형(맞벌이 3·외벌이 안정 6·프리랜서 변동 9·자영업 12개월) + 부양가족 +1개월(최대 +3)
     → 권장 비상금 = 월 필수생활비 × 권장 개월
   - ③ 현재 비상금 · 월 저축 여력 · 연 수익률 · 과세(일반 15.4% · 비과세 0%)
   - 결과: 현재 버팀 기간(runway) · 목표까지 개월 · 월 이자(세후) · 기간별/버팀/금리별 표
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var ITEM_FIELDS = [
    ['housing', 'ef-housing'], ['food', 'ef-food'], ['transit', 'ef-transit'],
    ['care', 'ef-care'], ['debt', 'ef-debt']
  ];
  var PRESET_BUTTONS = [
    ['ef-preset-single', 'single'],
    ['ef-preset-dual', 'dual'],
    ['ef-preset-family', 'family'],
    ['ef-preset-freelance', 'freelance']
  ];

  function currentIncomeType() {
    var el = $('ef-income');
    var v = el ? el.value : 'single';
    for (var i = 0; i < Calc.EMERGENCY_FUND.incomeTypes.length; i++) {
      if (Calc.EMERGENCY_FUND.incomeTypes[i].key === v) return v;
    }
    return 'single';
  }

  function currentTax() {
    var el = $('ef-tax');
    return (el && el.value && Calc.EMERGENCY_FUND.tax[el.value]) ? el.value : 'general';
  }

  function currentInput() {
    return {
      housing: val('ef-housing'), food: val('ef-food'), transit: val('ef-transit'),
      care: val('ef-care'), debt: val('ef-debt'),
      incomeType: currentIncomeType(), dependents: val('ef-dependents'),
      current: val('ef-current'), monthlySave: val('ef-save'),
      ratePct: val('ef-rate'), taxKey: currentTax()
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      housing: String(Math.round(i.housing)), food: String(Math.round(i.food)),
      transit: String(Math.round(i.transit)), care: String(Math.round(i.care)),
      debt: String(Math.round(i.debt)), income: i.incomeType,
      dependents: String(Math.round(i.dependents)),
      current: String(Math.round(i.current)), save: String(Math.round(i.monthlySave)),
      rate: String(i.ratePct), tax: i.taxKey
    };
  }

  function applyParams(q) {
    var applied = false;
    for (var i = 0; i < ITEM_FIELDS.length; i++) {
      var key = ITEM_FIELDS[i][0], id = ITEM_FIELDS[i][1];
      if (q[key] == null || q[key] === '') continue;
      var n = UI.parse(q[key]);
      if (isFinite(n) && n >= 0 && $(id)) { $(id).value = UI.won(n); applied = true; }
    }
    if (q.income) {
      for (var k = 0; k < Calc.EMERGENCY_FUND.incomeTypes.length; k++) {
        if (Calc.EMERGENCY_FUND.incomeTypes[k].key === q.income && $('ef-income')) {
          $('ef-income').value = q.income; applied = true; break;
        }
      }
    }
    if (q.dependents != null && q.dependents !== '') {
      var d = UI.parse(q.dependents);
      if (isFinite(d) && d >= 0 && $('ef-dependents')) { $('ef-dependents').value = String(Math.round(d)); applied = true; }
    }
    if (q.current != null && q.current !== '') {
      var c = UI.parse(q.current);
      if (isFinite(c) && c >= 0 && $('ef-current')) { $('ef-current').value = UI.won(c); applied = true; }
    }
    if (q.save != null && q.save !== '') {
      var s = UI.parse(q.save);
      if (isFinite(s) && s >= 0 && $('ef-save')) { $('ef-save').value = UI.won(s); applied = true; }
    }
    if (q.rate != null && q.rate !== '') {
      var r = UI.parse(q.rate);
      if (isFinite(r) && r >= 0 && $('ef-rate')) { $('ef-rate').value = String(r); applied = true; }
    }
    if (q.tax && Calc.EMERGENCY_FUND.tax[q.tax] && $('ef-tax')) {
      $('ef-tax').value = q.tax;
      applied = true;
    }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(p) { return (Math.round(p * 10) / 10) + '%'; }
  function hoursText(h) { return (Math.round(h * 10) / 10) + '시간'; }
  function runwayText(m) { return (Math.round(m * 10) / 10) + '개월'; }
  function monthsText(m) { return m < 0 ? '—' : (m === 0 ? '이미 충족' : m + '개월'); }
  function rateText(r) { return (Math.round(r * 10) / 10) + '%'; }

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

  function targetRows(r) {
    var out = [];
    for (var i = 0; i < r.targetTable.length; i++) {
      var p = r.targetTable[i];
      var cls = p.isRecommended ? ' class="is-highlight"' : '';
      var gap = p.excess > 0 ? ('+' + wonText(p.excess) + ' 여유') : wonText(p.shortfall);
      var need = p.monthsNeeded < 0 ? '—' : (p.monthsNeeded === 0 ? '달성' : p.monthsNeeded + '개월');
      out.push('<tr' + cls + '><td>' + p.months + '개월</td><td class="is-num">' + wonText(p.target) +
        '</td><td class="is-num">' + gap + '</td><td class="is-num">' + need +
        '</td><td class="is-num">' + wonText(p.monthlyNet) + '</td></tr>');
    }
    return out.join('');
  }

  function runwayRows(r) {
    var out = [];
    for (var i = 0; i < r.runwayRows.length; i++) {
      var p = r.runwayRows[i];
      var cls = p.isRecommended ? ' class="is-highlight"' : '';
      out.push('<tr' + cls + '><td>' + UI.escape(p.label) + '</td><td class="is-num">' + wonText(p.expense) +
        '</td><td class="is-num">' + runwayText(p.months) + '</td></tr>');
    }
    return out.join('');
  }

  function rateRows(r) {
    var out = [];
    for (var i = 0; i < r.rateRows.length; i++) {
      var p = r.rateRows[i];
      var cls = p.isCurrent ? ' class="is-highlight"' : '';
      out.push('<tr' + cls + '><td>' + rateText(p.ratePct) + '</td><td class="is-num">' + wonText(Math.round(p.monthlyGross)) +
        '</td><td class="is-num">' + wonText(p.annualNetGeneral) +
        '</td><td class="is-num">' + wonText(p.annualNetExempt) + '</td></tr>');
    }
    return out.join('');
  }

  function render() {
    var r = Calc.emergencyFundCalc(currentInput());
    last = r;
    setBadge('out-ef-verdict', r);
    UI.text('out-ef-hero-label', '권장 비상금');
    UI.text('out-ef-hero', r.valid ? wonText(r.target) : '—');
    UI.text('out-ef-hero-sub', r.valid
      ? ('월 필수생활비 ' + wonText(r.monthly) + ' × ' + r.recMonths + '개월 (' + r.incomeTypeShort + ' ' + r.baseMonths + '개월 + 부양가족 ' + r.extraMonths + '개월)')
      : '월 필수 생활비를 입력하면 권장 비상금이 계산됩니다.');
    UI.text('out-ef-monthly', wonText(r.monthly));
    UI.text('out-ef-months', r.recMonths + '개월');
    UI.text('out-ef-current', wonText(r.current));
    UI.text('out-ef-shortfall', wonText(r.shortfall));
    UI.text('out-ef-runway', runwayText(r.runwayNow));
    UI.text('out-ef-until', monthsText(r.monthsToTarget));
    UI.text('out-ef-cur-interest', wonText(r.currentMonthlyNet));
    UI.text('out-ef-target-interest', wonText(r.targetMonthlyNet));
    UI.text('out-ef-hours', hoursText(r.targetWageHours));
    UI.html('ef-target-body', targetRows(r));
    UI.html('ef-runway-body', runwayRows(r));
    UI.html('ef-rate-body', rateRows(r));
    UI.text('out-ef-note', '월 필수생활비 ' + wonText(r.monthly) + ' × ' + r.recMonths + '개월 = 권장 비상금 ' + wonText(r.target) +
      ' · 현재 권장의 ' + pctText(r.coveragePct) + ' · 연 ' + r.ratePct + '% · ' + r.taxLabel +
      ' · 2027 최저시급 10,700원(고용노동부 고시 제2026-60호) · 근거: 소득세법 제129조(이자소득세 14%), 지방세법 제103조의13, 조세특례제한법 제88조의2(비과세종합저축), 예금자보호법(1인 1억 원) · 참고용 추정치입니다.');
    listWarnings('ef-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.incomeTypeShort + ' ' + r.baseMonths + '개월 + 부양가족 ' + r.extraMonths + '개월 = 권장 ' + r.recMonths + '개월 · 연 ' + r.ratePct + '% · ' + r.taxShort;
    lastSummary =
      '[세후지갑 비상금·생활비 버팀목]\n' +
      '조건: ' + cond + ' · 월 필수생활비 ' + wonText(r.monthly) + ' (주거 ' + wonText(r.amounts.housing) + ' · 식비 ' + wonText(r.amounts.food) +
      ' · 교통·통신 ' + wonText(r.amounts.transit) + ' · 보험·의료·교육 ' + wonText(r.amounts.care) + ' · 대출·카드 ' + wonText(r.amounts.debt) + ')\n' +
      '· 권장 비상금: ' + wonText(r.target) + ' (월 ' + wonText(r.monthly) + ' × ' + r.recMonths + '개월)\n' +
      '· 현재 비상금: ' + wonText(r.current) + ' (권장의 ' + pctText(r.coveragePct) + ') · ' + (r.excess > 0 ? '여유 +' + wonText(r.excess) : '부족 ' + wonText(r.shortfall)) + '\n' +
      '· 현재 버팀 기간: ' + runwayText(r.runwayNow) + ' · 권장 비상금을 채우면 ' + r.recMonths + '개월 · 목표까지 ' + monthsText(r.monthsToTarget) + ' (월 ' + wonText(r.monthlySave) + ' 저축)\n' +
      '· 예치 이자: 현재 월 ' + wonText(r.currentMonthlyNet) + ' · 권장 비상금 월 ' + wonText(r.targetMonthlyNet) + ' (세후, 연 ' + r.ratePct + '%, ' + r.taxShort + ')';
    lastCard = {
      title: '비상금·생활비 버팀목',
      subtitle: '월 ' + wonText(r.monthly) + ' × ' + r.recMonths + '개월 · 현재 ' + pctText(r.coveragePct) + ' · 연 ' + r.ratePct + '%',
      headline: {
        label: '권장 비상금 (' + r.recMonths + '개월)', value: wonText(r.target),
        sub: '현재 ' + wonText(r.current) + ' · ' + (r.excess > 0 ? '충족 +' + wonText(r.excess) : '부족 ' + wonText(r.shortfall))
      },
      rows: [
        { label: '월 필수생활비', value: wonText(r.monthly) },
        { label: '권장 개월', value: r.recMonths + '개월 (' + r.incomeTypeShort + ' ' + r.baseMonths + ' + 부양가족 ' + r.extraMonths + ')' },
        { label: '현재 버팀 기간', value: runwayText(r.runwayNow) },
        { label: '목표까지 (월 ' + wonText(r.monthlySave) + ')', value: monthsText(r.monthsToTarget) },
        { label: '권장 비상금 월 이자 (세후)', value: wonText(r.targetMonthlyNet) }
      ],
      notes: [
        '소득 유형 ' + r.incomeTypeLabel + ' ' + r.baseMonths + '개월 + 부양가족 ' + r.extraMonths + '개월 = ' + r.recMonths + '개월. 연 ' + r.ratePct + '% · ' + r.taxLabel + '.',
        '2027 최저시급 10,700원(고용노동부 고시 제2026-60호) 기준 ' + hoursText(r.targetWageHours) + ' · 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(key) {
    var p = Calc.EMERGENCY_FUND.presets[key];
    if (!p) return;
    for (var i = 0; i < ITEM_FIELDS.length; i++) {
      var k = ITEM_FIELDS[i][0], id = ITEM_FIELDS[i][1];
      if ($(id) && typeof p.amounts[k] === 'number') $(id).value = UI.won(p.amounts[k]);
    }
    if ($('ef-income')) $('ef-income').value = p.incomeType;
    if ($('ef-dependents')) $('ef-dependents').value = String(p.dependents);
    if ($('ef-current')) $('ef-current').value = UI.won(p.current);
    if ($('ef-save')) $('ef-save').value = UI.won(p.monthlySave);
    if ($('ef-rate')) $('ef-rate').value = String(p.ratePct);
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('ef-form');
    if (!form) return;

    ['ef-housing', 'ef-food', 'ef-transit', 'ef-care', 'ef-debt', 'ef-dependents', 'ef-current', 'ef-save'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    if ($('ef-rate')) UI.bindDecimalInput($('ef-rate'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    if ($('ef-income')) $('ef-income').addEventListener('change', render);
    if ($('ef-tax')) $('ef-tax').addEventListener('change', render);

    if (SHARE) {
      SHARE.init({
        page: 'emergency-fund.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-emergency-fund-' + SHARE.stamp() + '.png'; },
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
