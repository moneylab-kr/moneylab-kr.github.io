/* =========================================================
   가정용 상·하수도요금·물이용부담금 계산기 (water-bill.html) — 38차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.waterBillCalc 로만 합니다.
   - 수도요금 = 상수도 사용요금(사용량 × 단가) + 구경별 기본요금 + 하수도 사용료 + 물이용부담금
   - 2026년 12월 기준 가정용 단가(원/㎥), 8개 지역 + 직접 입력
     서울 580/480/170 · 인천 620/(410·670·1,030)/170 · 부산 920/(580·750·790·1,110)/149.8
     대구 690/540/159.6 · 광주 700/510/169.66 · 대전 610/530/170 · 울산 960/(650·920·1,890)/55.3
     경기 수원 590/427/170
   - 기본요금: 최소 구경(서울·인천·부산·대전·수원 15mm, 대구·광주·울산 13mm) · 20 · 25 · 32mm
   - 2개월 격월 고지: 사용량 ÷ 2(월평균, 소수 둘째 자리 절사) → 1개월 요율 → × 2
   - 기초생활수급자 월 10㎥ 감면 · 다자녀 감면(지역별 조례)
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
    ['wb-preset-solo', { usage: 8, months: 1, people: 1 }],
    ['wb-preset-newlywed', { usage: 16, months: 1, people: 2 }],
    ['wb-preset-family4', { usage: 28, months: 1, people: 4 }],
    ['wb-preset-bimonthly', { usage: 50, months: 2, people: 4 }]
  ];

  function validRegion(v) {
    var list = Calc.WATER_BILL.regions, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === v) return v; }
    return 'seoul';
  }
  function validMode(v) { return v === 'meter' ? 'meter' : 'usage'; }
  function validPeriod(v) { return String(v) === '2' ? '2' : '1'; }
  function validSize(v) { return (v === '20' || v === '25' || v === '32') ? v : 'min'; }
  function validDiscount(v) { return (v === 'basic' || v === 'multi') ? v : 'none'; }
  function validKids(v) { return v === '3' ? '3' : '2'; }
  function validPeople(v) {
    var n = Math.round(UI.parse(v));
    if (!isFinite(n) || n < 1) return '1';
    if (n > 9) return '9';
    return String(n);
  }

  function currentInput() {
    return {
      region: validRegion(strVal('wb-region')),
      mode: validMode(strVal('wb-mode')),
      period: validPeriod(strVal('wb-period')),
      usage: val('wb-usage'),
      prev: val('wb-prev'),
      cur: val('wb-cur'),
      people: val('wb-people'),
      size: validSize(strVal('wb-size')),
      discount: validDiscount(strVal('wb-discount')),
      kids: validKids(strVal('wb-kids')),
      customWater: val('wb-custom-water'),
      customSewer: val('wb-custom-sewer'),
      customFee: val('wb-custom-fee'),
      customBase: strVal('wb-custom-base')
    };
  }

  function roundStr(n, digits) {
    var p = Math.pow(10, digits);
    var v = Math.round(UI.parse(String(n)) * p) / p;
    return String(v);
  }

  function contextParams() {
    var i = currentInput();
    var r = Calc.waterBillCalc(i);
    return {
      region: r.region,
      mode: r.mode,
      period: String(r.months),
      usage: roundStr(r.usageTotal, 1),
      prev: String(Math.round(i.prev)),
      cur: String(Math.round(i.cur)),
      people: String(r.people),
      size: r.size,
      discount: r.discountKey === 'none' ? 'none' : r.discountKey,
      kids: r.children,
      water: roundStr(UI.parse($('wb-custom-water') ? $('wb-custom-water').value : 580), 2),
      sewer: roundStr(UI.parse($('wb-custom-sewer') ? $('wb-custom-sewer').value : 480), 2),
      fee: roundStr(UI.parse($('wb-custom-fee') ? $('wb-custom-fee').value : 170), 2),
      base: String(Math.round(UI.parse($('wb-custom-base') ? $('wb-custom-base').value : 1080)))
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.region != null && q.region !== '') { if ($('wb-region')) { $('wb-region').value = validRegion(String(q.region)); applied = true; } }
    if (q.mode === 'usage' || q.mode === 'meter') { if ($('wb-mode')) { $('wb-mode').value = q.mode; applied = true; } }
    if (q.period === '1' || q.period === '2') { if ($('wb-period')) { $('wb-period').value = q.period; applied = true; } }
    if (q.usage != null && q.usage !== '') { var u = UI.parse(q.usage); if (isFinite(u) && u >= 0 && $('wb-usage')) { $('wb-usage').value = UI.won(u); applied = true; } }
    if (q.prev != null && q.prev !== '') { var pv = UI.parse(q.prev); if (isFinite(pv) && pv >= 0 && $('wb-prev')) { $('wb-prev').value = UI.won(pv); applied = true; } }
    if (q.cur != null && q.cur !== '') { var cv = UI.parse(q.cur); if (isFinite(cv) && cv >= 0 && $('wb-cur')) { $('wb-cur').value = UI.won(cv); applied = true; } }
    if (q.people != null && q.people !== '') { if ($('wb-people')) { $('wb-people').value = validPeople(q.people); applied = true; } }
    if (q.size != null && q.size !== '') { if ($('wb-size')) { $('wb-size').value = validSize(String(q.size)); applied = true; } }
    if (q.discount != null && q.discount !== '') { if ($('wb-discount')) { $('wb-discount').value = validDiscount(String(q.discount)); applied = true; } }
    if (q.kids != null && q.kids !== '') { if ($('wb-kids')) { $('wb-kids').value = validKids(String(q.kids)); applied = true; } }
    if (q.water != null && q.water !== '') { var w = UI.parse(q.water); if (isFinite(w) && w > 0 && $('wb-custom-water')) { $('wb-custom-water').value = String(Math.round(w * 100) / 100); applied = true; } }
    if (q.sewer != null && q.sewer !== '') { var s = UI.parse(q.sewer); if (isFinite(s) && s >= 0 && $('wb-custom-sewer')) { $('wb-custom-sewer').value = String(Math.round(s * 100) / 100); applied = true; } }
    if (q.fee != null && q.fee !== '') { var f = UI.parse(q.fee); if (isFinite(f) && f >= 0 && $('wb-custom-fee')) { $('wb-custom-fee').value = String(Math.round(f * 100) / 100); applied = true; } }
    if (q.base != null && q.base !== '') { var b = UI.parse(q.base); if (isFinite(b) && b >= 0 && $('wb-custom-base')) { $('wb-custom-base').value = UI.won(b); applied = true; } }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function m3Text(n) {
    var v = Math.round(n * 10) / 10;
    var parts = String(v).split('.');
    var head = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (parts.length > 1 ? head + '.' + parts[1] : head) + ' ㎥';
  }
  function num1(n) {
    var v = Math.round(n * 10) / 10;
    var parts = String(v).split('.');
    var head = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.length > 1 ? head + '.' + parts[1] : head;
  }
  function sizeLabel(r) {
    if (r.size === 'min') return r.minSize + ' (최소)';
    return r.size + 'mm';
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
      if (r && r.valid) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : (r.verdictKey === 'over' ? 'badge--over' : 'badge--warn'));
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function syncVisibility() {
    var mode = validMode(strVal('wb-mode'));
    var region = validRegion(strVal('wb-region'));
    var discount = validDiscount(strVal('wb-discount'));
    if ($('wb-usage-wrap')) $('wb-usage-wrap').hidden = mode !== 'usage';
    if ($('wb-meter-wrap')) $('wb-meter-wrap').hidden = mode !== 'meter';
    if ($('wb-custom-wrap')) $('wb-custom-wrap').hidden = region !== 'custom';
    if ($('wb-kids-wrap')) $('wb-kids-wrap').hidden = discount !== 'multi';
  }

  function usageRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.usageTable.length; i++) {
      p = r.usageTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td class="is-num">' + UI.won(p.usage) + ' ㎥</td>' +
        '<td class="is-num">' + wonText(p.waterUse) + '</td><td class="is-num">' + wonText(p.base) + '</td>' +
        '<td class="is-num">' + wonText(p.sewer) + '</td><td class="is-num">' + wonText(p.fee) + '</td>' +
        '<td class="is-num">' + wonText(p.total) + '</td></tr>');
    }
    return out.join('');
  }

  function regionRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.regionTable.length; i++) {
      p = r.regionTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td>' + UI.escape(p.label) + '</td><td>' + UI.escape(p.operator) + '</td>' +
        '<td class="is-num">' + UI.won(p.water) + '</td><td class="is-num">' + UI.won(p.sewerMin) + '</td>' +
        '<td class="is-num">' + num1(p.fee) + '</td><td class="is-num">' + wonText(p.base) + '</td>' +
        '<td class="is-num">' + wonText(p.total) + '</td></tr>');
    }
    return out.join('');
  }

  function presetRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.presetTable.length; i++) {
      p = r.presetTable[i];
      var cond = UI.won(p.people) + '인 · ' + UI.won(p.usage) + '㎥' + (p.months === 2 ? ' (2개월 고지 → 월 ' + num1(p.monthlyAvg) + '㎥)' : '');
      out.push('<tr><td>' + UI.escape(p.label) + '</td><td>' + cond + '</td><td class="is-num">' + num1(p.monthlyAvg) + ' ㎥</td>' +
        '<td class="is-num">' + wonText(p.monthlyTotal) + '</td><td class="is-num">' + wonText(p.periodTotal) + (p.months === 2 ? ' (2개월)' : '') + '</td></tr>');
    }
    return out.join('');
  }

  function heroLabelOf(r) {
    if (!r.valid) return '예상 월 수도요금';
    return '예상 월 수도요금 (' + r.regionLabel + ' · ' + sizeLabel(r) + ')';
  }

  function heroSubOf(r) {
    if (!r.valid) return '사용량(㎥)을 입력하면 바로 계산합니다.';
    var s = '상수도 ' + wonText(r.waterUse) + ' + 기본 ' + wonText(r.base) + ' + 하수도 ' + wonText(r.sewer) + ' + 물이용부담금 ' + wonText(r.fee);
    if (r.discountAmt > 0) s += ' − 감면 ' + wonText(r.discountAmt);
    return s;
  }

  function rateNoteOf(r) {
    if (r.region === 'custom') return '직접 입력 상수도 ' + num1(r.water) + '원/㎥·하수도 ' + num1(r.sewerRate) + '원/㎥·물이용부담금 ' + num1(r.feeRate) + '원/㎥·기본요금 ' + wonText(r.base);
    return r.regionLabel + ' 가정용 상수도 ' + UI.won(r.water) + '원/㎥·하수도 ' + (r.sewerRate > 0 ? UI.won(r.sewerRate) + '원/㎥' : '구간 누진') +
      '·물이용부담금 ' + num1(r.feeRate) + '원/㎥(' + r.feeBasis + ')·기본요금 ' + wonText(r.base) + '(' + sizeLabel(r) + ')';
  }

  function sewerNoteOf(r) {
    if (!r.sewerRate && r.sewerTable && r.sewerTable.length > 1) {
      var parts = [], i;
      for (i = 0; i < r.sewerTable.length; i++) {
        var s = r.sewerTable[i];
        if (s.qty > 0) parts.push(s.label + ' ' + num1(s.qty) + '㎥×' + UI.won(s.rate) + '원=' + wonText(s.amount));
      }
      return '하수도 ' + parts.join(' + ');
    }
    return '하수도 ' + m3Text(r.monthlyAvg) + ' × ' + UI.won(r.sewerRate) + '원/㎥ = ' + wonText(r.sewer);
  }

  function noteTextOf(r) {
    if (!r.valid) {
      return '사용량(㎥)을 입력하면 2026년 12월 가정용 상·하수도 단가와 구경별 기본요금으로 월·격월 수도요금을 계산합니다.';
    }
    var bd = '월평균 ' + m3Text(r.monthlyAvg) + '(고지 ' + m3Text(r.usageTotal) + ' ÷ ' + r.months + '개월)' +
      ' · 상수도 ' + m3Text(r.monthlyAvg) + ' × ' + UI.won(r.water) + '원/㎥ = ' + wonText(r.waterUse) +
      ' · 기본요금 ' + wonText(r.base) + '(' + sizeLabel(r) + ')' +
      ' · ' + sewerNoteOf(r) +
      ' · 물이용부담금 ' + m3Text(r.monthlyAvg) + ' × ' + num1(r.feeRate) + '원/㎥ = ' + wonText(r.fee) +
      (r.discountAmt > 0 ? ' − 감면 ' + wonText(r.discountAmt) + '(' + r.discountLabel + ')' : '') +
      ' = 월 ' + wonText(r.monthlyTotal) + (r.months === 2 ? ' × 2개월 = ' + wonText(r.periodTotal) : '') + ' · 연간 ' + wonText(r.annual);
    return bd + ' · ' + rateNoteOf(r) + ' · 근거: ' + (r.source || '고지서 단가') + ' (' + (r.asOf || '2026년 12월') + ') · 물이용부담금 원 단위 10원 절사 · 부가가치세 없음 · 참고용 추정치입니다.';
  }

  function render() {
    syncVisibility();
    var r = Calc.waterBillCalc(currentInput());
    last = r;
    setBadge('out-wb-verdict', r);
    UI.text('out-wb-hero-label', heroLabelOf(r));
    UI.text('out-wb-hero', r.valid ? wonText(r.monthlyTotal) : '—');
    UI.text('out-wb-hero-sub', heroSubOf(r));
    UI.text('out-wb-usage', r.valid ? m3Text(r.usageTotal) + (r.months === 2 ? ' · 2개월 고지' : ' · 1개월') : '—');
    UI.text('out-wb-monthly', r.valid ? m3Text(r.monthlyAvg) : '—');
    UI.text('out-wb-people', UI.won(r.people) + '인 · 1인당 ' + num1(r.perPerson) + ' ㎥');
    UI.text('out-wb-water', r.valid ? wonText(r.waterUse) : '—');
    UI.text('out-wb-base', wonText(r.base));
    UI.text('out-wb-sewer', r.valid ? wonText(r.sewer) : '—');
    UI.text('out-wb-fee', r.valid ? wonText(r.fee) : '—');
    UI.text('out-wb-discount', r.valid ? (r.discountAmt > 0 ? '−' + wonText(r.discountAmt) : '0원') : '—');
    UI.text('out-wb-unit', r.valid ? num1(r.unitPerM3) + '원/㎥' : '—');
    UI.text('out-wb-period-label', r.months === 2 ? '이번 고지 예상액 (2개월)' : '이번 달 예상액 (1개월)');
    UI.text('out-wb-period', r.valid ? wonText(r.periodTotal) : '—');
    UI.text('out-wb-annual', r.valid ? wonText(r.annual) : '—');
    UI.text('out-wb-accent-label', (r.months === 2 ? '2개월 고지 예상 납부액' : '월 예상 납부액') + ' (감면 반영' + (r.discountAmt > 0 ? ' · ' + r.discountLabel : '') + ')');
    UI.text('out-wb-accent', r.valid ? wonText(r.periodTotal) : '—');
    UI.html('wb-usage-body', usageRows(r));
    UI.html('wb-region-body', regionRows(r));
    UI.html('wb-preset-body', presetRows(r));
    UI.text('out-wb-note', noteTextOf(r));
    listWarnings('wb-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.regionLabel + ' · ' + sizeLabel(r) + ' · 월 ' + m3Text(r.monthlyAvg) + (r.months === 2 ? ' (2개월 고지 ' + m3Text(r.usageTotal) + ')' : '') + ' · ' + UI.won(r.people) + '인';
    lastSummary =
      '[세후지갑 상·하수도요금]\n' +
      '조건: ' + cond + '\n' +
      '· 상수도 사용요금: ' + wonText(r.waterUse) + ' (' + m3Text(r.monthlyAvg) + ' × ' + UI.won(r.water) + '원/㎥)\n' +
      '· 기본요금: ' + wonText(r.base) + ' (' + sizeLabel(r) + ')\n' +
      '· 하수도 사용료: ' + wonText(r.sewer) + '\n' +
      '· 물이용부담금: ' + wonText(r.fee) + ' (' + num1(r.feeRate) + '원/㎥)\n' +
      (r.discountAmt > 0 ? '· 감면: −' + wonText(r.discountAmt) + ' (' + r.discountLabel + ')\n' : '') +
      '· 예상 월 수도요금: ' + wonText(r.monthlyTotal) + '\n' +
      '· 이번 고지(' + r.months + '개월): ' + wonText(r.periodTotal) + ' · 연간: ' + wonText(r.annual) + '\n' +
      '· 근거: ' + (r.source || '고지서 단가') + ' (' + (r.asOf || '2026년 12월') + ') · 2026-12-30 기준';
    lastCard = {
      title: '상·하수도요금',
      subtitle: cond,
      headline: { label: heroLabelOf(r), value: wonText(r.monthlyTotal), sub: heroSubOf(r) },
      rows: [
        { label: '상수도 사용요금', value: wonText(r.waterUse) },
        { label: '기본요금 (' + sizeLabel(r) + ')', value: wonText(r.base) },
        { label: '하수도 사용료', value: wonText(r.sewer) },
        { label: '물이용부담금', value: wonText(r.fee) },
        { label: '연간 예상 (' + r.months + '개월 고지 기준)', value: wonText(r.annual) }
      ],
      notes: [
        r.months === 2 ? '2개월 고지서 사용량 ÷ 2 월평균에 1개월 요율표를 적용한 뒤 2개월분으로 계산' : '1개월 검침 기준 · 부가가치세 없음',
        (r.source || '') + ' (' + (r.asOf || '') + ') · 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(p) {
    if ($('wb-mode')) $('wb-mode').value = 'usage';
    if ($('wb-period')) $('wb-period').value = String(p.months);
    if ($('wb-usage')) $('wb-usage').value = UI.won(p.usage);
    if ($('wb-people')) $('wb-people').value = String(p.people);
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('wb-form');
    if (!form) return;

    if ($('wb-usage')) UI.bindNumberInput($('wb-usage'), render);
    if ($('wb-prev')) UI.bindNumberInput($('wb-prev'), render);
    if ($('wb-cur')) UI.bindNumberInput($('wb-cur'), render);
    if ($('wb-custom-base')) UI.bindNumberInput($('wb-custom-base'), render);
    if ($('wb-custom-water')) UI.bindDecimalInput($('wb-custom-water'), render);
    if ($('wb-custom-sewer')) UI.bindDecimalInput($('wb-custom-sewer'), render);
    if ($('wb-custom-fee')) UI.bindDecimalInput($('wb-custom-fee'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    if (SHARE) {
      SHARE.init({
        page: 'water-bill.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-water-bill-' + SHARE.stamp() + '.png'; },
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
