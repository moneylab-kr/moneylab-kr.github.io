/* =========================================================
   주택용 전기요금·겨울 난방비 계산기 (electricity-bill.html) — 32차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.electricityBillCalc 로만 합니다.
   - 한국전력 주택용 전력(저압·고압) 3단계 누진 (2023-05-16 적용·2026-12-28 현재 유지)
     · 기타 계절·동계(12~2월): 200kWh / 400kWh 구간, 하계(7~8월): 300kWh / 450kWh 구간
     · 하계·동계 1,000kWh 초과분 슈퍼유저 요금(저압 736.2원·고압 593.3원/kWh)
   - 기후환경요금 9.0원/kWh · 연료비조정요금 +5.0원/kWh(2026 4Q·2027 1Q)
   - 부가가치세 10%(원 미만 반올림) · 전력산업기반기금 2.7%(10원 미만 절사) · 청구금액 10원 미만 절사
   - ① 계약종별(저압·고압) ② 계절(동계·기타·하계)
     ③ 기본 월 사용량(kWh) + 가전 소비전력(W) × 하루 사용시간 × 사용일수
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
    ['eb-preset-blanket', 'blanket'],
    ['eb-preset-heater', 'heater'],
    ['eb-preset-aircon', 'aircon'],
    ['eb-preset-super', 'super']
  ];
  var APP_BUTTONS = [
    ['eb-app-blanket', 'blanket'],
    ['eb-app-mat', 'mat'],
    ['eb-app-heater', 'heater'],
    ['eb-app-fanheater', 'fanheater'],
    ['eb-app-aircon', 'aircon'],
    ['eb-app-dehumid', 'dehumid']
  ];

  function validPlan(v) { return v === 'high' ? 'high' : 'low'; }
  function validSeason(v) { return (v === 'summer' || v === 'normal') ? v : 'winter'; }

  function currentInput() {
    return {
      plan: validPlan(strVal('eb-plan')),
      season: validSeason(strVal('eb-season')),
      baseUsage: val('eb-base'),
      watt: val('eb-watt'),
      hours: val('eb-hours'),
      days: val('eb-days') || 30
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      plan: i.plan,
      season: i.season,
      base: String(Math.round(i.baseUsage)),
      watt: String(i.watt),
      hours: String(i.hours),
      days: String(i.days)
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.plan && $('eb-plan')) {
      if (q.plan === 'low' || q.plan === 'high') { $('eb-plan').value = q.plan; applied = true; }
    }
    if (q.season && $('eb-season')) {
      if (q.season === 'winter' || q.season === 'summer' || q.season === 'normal') { $('eb-season').value = q.season; applied = true; }
    }
    if (q.base != null && q.base !== '') {
      var b = UI.parse(q.base);
      if (isFinite(b) && b >= 0 && $('eb-base')) { $('eb-base').value = UI.won(b); applied = true; }
    }
    if (q.watt != null && q.watt !== '') {
      var w = UI.parse(q.watt);
      if (isFinite(w) && w >= 0 && $('eb-watt')) { $('eb-watt').value = UI.won(w); applied = true; }
    }
    if (q.hours != null && q.hours !== '') {
      var h = UI.parse(q.hours);
      if (isFinite(h) && h >= 0 && $('eb-hours')) { $('eb-hours').value = String(h); applied = true; }
    }
    if (q.days != null && q.days !== '') {
      var d = UI.parse(q.days);
      if (isFinite(d) && d >= 0 && $('eb-days')) { $('eb-days').value = UI.won(d); applied = true; }
    }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function kwhText(n) { return UI.won(n) + ' kWh'; }
  function signedWon(n) {
    if (n === 0) return '0원';
    return (n > 0 ? '+' : '−') + UI.won(Math.abs(n)) + '원';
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
      if (r) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : (r.verdictKey === 'over' ? 'badge--over' : 'badge--warn'));
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function tierCellOf(row) {
    if (row.isSuper) return '3단계 · 슈퍼유저';
    return row.tier + '단계';
  }

  function usageRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.usageTable.length; i++) {
      p = r.usageTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td class="is-num">' + kwhText(p.usage) +
        '</td><td>' + tierCellOf(p) + '</td><td class="is-num">' + wonText(p.base) +
        '</td><td class="is-num">' + wonText(p.subtotal) + '</td><td class="is-num">' + wonText(p.total) + '</td></tr>');
    }
    return out.join('');
  }

  function applianceRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.applianceTable.length; i++) {
      p = r.applianceTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td>' + UI.escape(p.label) +
        '<br><small>' + UI.escape(p.memo) + '</small></td><td class="is-num">' + kwhText(p.kwh) +
        '</td><td class="is-num">' + signedWon(p.cost) + '</td><td class="is-num">' + wonText(p.total) +
        '</td><td>' + (p.isSuper ? '3단계 · 슈퍼유저' : p.tier + '단계') + '</td></tr>');
    }
    return out.join('');
  }

  function heroLabelOf(r) {
    if (!r.valid) return '예상 월 전기요금';
    return '예상 월 전기요금 (' + r.seasonShort + ' · ' + r.planLabel + ')';
  }

  function heroSubOf(r) {
    if (!r.valid) return '월 사용량을 입력하면 바로 계산합니다.';
    if (r.applianceKwh > 0) {
      return '기본 ' + kwhText(r.baseKwh) + ' + 가전 ' + kwhText(r.applianceKwh) + ' = ' + kwhText(r.totalKwh) +
        ' · 가전 없을 때 ' + wonText(r.baseBillTotal) + '보다 ' + signedWon(r.applianceCost);
    }
    return '월 ' + kwhText(r.totalKwh) + ' · ' + (r.superOn ? '3단계 · 슈퍼유저 구간' : r.tierLabel);
  }

  function seasonNoteOf(r) {
    if (r.season === 'winter') {
      return '동계(12~2월)는 누진 구간이 200·400kWh로 기타 계절과 같고, 1,000kWh를 넘는 초과분에만 슈퍼유저 요금(저압 736.2원·고압 593.3원/kWh)이 붙습니다.';
    }
    if (r.season === 'summer') {
      return '하계(7~8월)는 1구간 300kWh·2구간 450kWh까지로 넓고, 1,000kWh를 넘는 초과분에 슈퍼유저 요금이 붙습니다. 7월 1일~8월 31일 사용분에만 적용됩니다.';
    }
    return '기타 계절(1~6월·9~11월)은 200·400kWh 구간이고 슈퍼유저 요금이 없습니다. 한전 요금표의 기타 계절에는 12월도 들어가지만 12월은 동계 슈퍼유저 규정이 함께 적용되므로 이 계산기는 12~2월을 동계로 계산합니다.';
  }

  function breakdownOf(r) {
    var parts = [];
    parts.push('기본요금 ' + wonText(r.base) + '(' + r.tier + '단계)');
    var t = '전력량요금 ' + wonText(r.energyCharge) + '(' + [
      '1구간 ' + r.t1 + 'kWh×' + r.rate1.toFixed(1),
      '2구간 ' + r.t2 + 'kWh×' + r.rate2.toFixed(1),
      '3구간 ' + r.t3 + 'kWh×' + r.rate3.toFixed(1)
    ].join(' + ') + (r.superKwh > 0 ? ' + 슈퍼유저 ' + r.superKwh + 'kWh×' + r.superRate.toFixed(1) : '') + ')';
    parts.push(t);
    parts.push('기후환경요금 ' + wonText(r.climateCharge) + '(' + r.totalKwh + 'kWh×9.0)');
    parts.push('연료비조정요금 ' + wonText(r.fuelCharge) + '(' + r.totalKwh + 'kWh×5.0)');
    return parts.join(' + ');
  }

  function noteTextOf(r) {
    if (!r.valid) {
      return '기본 월 사용량과 가전 소비전력·사용시간을 입력하면 2026~2027년 한전 주택용 요금표로 예상 월 전기요금을 계산합니다.';
    }
    return breakdownOf(r) + ' = 전기요금계 ' + wonText(r.subtotal) + ' · 부가가치세 ' + wonText(r.vat) + '(10%) + 전력산업기반기금 ' +
      wonText(r.fund) + '(2.7%) · 청구금액 10원 미만 절사 · kWh당 평균 ' + r.unitAvg.toFixed(1) + '원 · ' + seasonNoteOf(r) +
      ' · 근거: 한국전력공사 주택용 전력 요금표(2023-05-16 적용, 2026-12-28 현재 유지)·기후환경요금 9.0원/kWh·연료비조정단가 +5.0원/kWh(2026년 4분기·2027년 1분기)·부가가치세법 제30조·전기사업법 시행령 제36조 · 참고용 추정치입니다.';
  }

  function render() {
    var r = Calc.electricityBillCalc(currentInput());
    last = r;
    setBadge('out-eb-verdict', r);
    UI.text('out-eb-hero-label', heroLabelOf(r));
    UI.text('out-eb-hero', r.valid ? wonText(r.total) : '—');
    UI.text('out-eb-hero-sub', heroSubOf(r));
    UI.text('out-eb-usage', r.valid ? kwhText(r.totalKwh) : '—');
    UI.text('out-eb-tier', r.valid ? (r.superOn ? '3단계 · 슈퍼유저 (1,000kWh 초과)' : r.tierLabel) : '—');
    UI.text('out-eb-appliance', r.valid ? kwhText(r.applianceKwh) + ' (' + r.applianceSharePct.toFixed(1) + '%)' : '—');
    UI.text('out-eb-appliance-cost', r.valid ? signedWon(r.applianceCost) : '—');
    UI.text('out-eb-base', r.valid ? wonText(r.base) : '—');
    UI.text('out-eb-energy', r.valid ? wonText(r.energyCharge) : '—');
    UI.text('out-eb-climate', r.valid ? wonText(r.climateCharge) : '—');
    UI.text('out-eb-fuel', r.valid ? wonText(r.fuelCharge) : '—');
    UI.text('out-eb-accent-label', '예상 월 청구금액 (부가세·기금 포함 · ' + r.seasonShort + ')');
    UI.text('out-eb-accent', r.valid ? wonText(r.total) : '—');
    UI.html('eb-usage-body', usageRows(r));
    UI.html('eb-appliance-body', applianceRows(r));
    UI.text('out-eb-note', noteTextOf(r));
    listWarnings('eb-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.planLabel + ' · ' + r.seasonLabel + ' · 기본 ' + kwhText(r.baseKwh) +
      ' + 가전 ' + r.watt + 'W × ' + r.hours + '시간 × ' + r.days + '일';
    lastSummary =
      '[세후지갑 주택용 전기요금·겨울 난방비]\n' +
      '조건: ' + cond + '\n' +
      '· 월 사용량: ' + kwhText(r.totalKwh) + ' (가전 ' + kwhText(r.applianceKwh) + ', ' + r.tierLabel + ')\n' +
      '· 전기요금계: ' + wonText(r.subtotal) + ' (기본 ' + wonText(r.base) + ' + 전력량 ' + wonText(r.energyCharge) + ' + 기후환경 ' + wonText(r.climateCharge) + ' + 연료비 ' + wonText(r.fuelCharge) + ')\n' +
      '· 부가가치세 10%: ' + wonText(r.vat) + ' / 전력산업기반기금 2.7%: ' + wonText(r.fund) + '\n' +
      '· ' + heroLabelOf(r) + ': ' + wonText(r.total) + '\n' +
      '· 가전 몫 추가 요금: ' + signedWon(r.applianceCost) + ' (가전 없을 때 ' + wonText(r.baseBillTotal) + ')\n' +
      '· 근거: 한국전력공사 주택용 전력 요금표(2023-05-16 적용) · 기후환경요금 9.0원/kWh · 연료비조정요금 +5.0원/kWh(2026 4분기·2027 1분기)';
    lastCard = {
      title: '전기요금·겨울 난방비',
      subtitle: cond,
      headline: { label: heroLabelOf(r), value: wonText(r.total), sub: heroSubOf(r) },
      rows: [
        { label: '월 사용량 (가전 포함)', value: kwhText(r.totalKwh) },
        { label: '누진 구간', value: r.superOn ? '3단계 · 슈퍼유저' : r.tierLabel },
        { label: '전력량요금', value: wonText(r.energyCharge) },
        { label: '가전 몫 추가 요금', value: signedWon(r.applianceCost) },
        { label: '전기요금계 (부가세·기금 전)', value: wonText(r.subtotal) }
      ],
      notes: [
        seasonNoteOf(r),
        '한국전력공사 주택용 전력 요금표(2023-05-16 적용)·기후환경요금 9.0원/kWh·연료비조정요금 +5.0원/kWh(2026 4분기·2027 1분기) · 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(key) {
    var list = Calc.ELECTRICITY_BILL.presets, p = null, i;
    for (i = 0; i < list.length; i++) {
      if (list[i].key === key) { p = list[i]; break; }
    }
    if (!p) return;
    if ($('eb-plan')) $('eb-plan').value = p.plan;
    if ($('eb-season')) $('eb-season').value = p.season;
    if ($('eb-base')) $('eb-base').value = UI.won(p.baseUsage);
    if ($('eb-watt')) $('eb-watt').value = UI.won(p.watt);
    if ($('eb-hours')) $('eb-hours').value = String(p.hours);
    if ($('eb-days')) $('eb-days').value = UI.won(p.days);
    render();
  }

  function applyAppliance(key) {
    var list = Calc.ELECTRICITY_BILL.appliances, ap = null, i;
    for (i = 0; i < list.length; i++) {
      if (list[i].key === key) { ap = list[i]; break; }
    }
    if (!ap) return;
    if ($('eb-watt')) $('eb-watt').value = UI.won(ap.watt);
    if ($('eb-hours')) $('eb-hours').value = String(ap.hours);
    if ($('eb-days')) $('eb-days').value = UI.won(ap.days);
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('eb-form');
    if (!form) return;

    if ($('eb-base')) UI.bindNumberInput($('eb-base'), render);
    if ($('eb-watt')) UI.bindNumberInput($('eb-watt'), render);
    if ($('eb-hours')) UI.bindDecimalInput($('eb-hours'), render);
    if ($('eb-days')) UI.bindNumberInput($('eb-days'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });
    APP_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyAppliance(pair[1]); });
    });

    if (SHARE) {
      SHARE.init({
        page: 'electricity-bill.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-electricity-bill-' + SHARE.stamp() + '.png'; },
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
