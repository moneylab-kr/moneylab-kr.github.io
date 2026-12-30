/* =========================================================
   겨울 도시가스·난방비 계산기 (heating-gas-bill.html) — 36차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.heatingGasCalc 로만 합니다.
   - 주택용 도시가스 요금: {(사용량 × 보정계수) × 평균열량 × 단가 + 기본요금} + 부가세 10%
     (서울도시가스·인천시·부산도시가스 등 공급사 요금산정방법)
   - 2026년 12월 1일 적용 주택용 소비자요금(원/MJ, 부가세 별도), 8개 지역 + 직접 입력
     서울 22.5268 · 경기 22.6226 · 인천 22.5084 · 부산 23.2186 · 대구 23.7742 · 울산 22.8770
     대전 취사 23.2332·난방 24.0740 · 광주 취사 22.0252·난방 23.2970 (취사·난방 겸용은 516MJ까지 취사 단가)
   - 기본요금: 서울·경기 1,250 · 인천 1,000 · 부산·대구 900 · 울산 778 · 대전 850 · 광주 750원/월
   - 난방온도 1℃ 낮추면 에너지 소비 약 7% 절감(산업통상자원부·한국에너지공단)
   - 사회적 배려대상자 요금 경감: 산업통상부고시 제2026-147호 (동절기 12~3월 월 최대 148,000원)
   - 2026 에너지바우처: 1인 295,200 · 2인 407,500 · 3인 532,700 · 4인 이상 701,300원
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function strVal(id) { return $(id) ? String($(id).value == null ? '' : $(id).value) : ''; }
  function checked(id) { return !!($(id) && $(id).checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var PRESET_BUTTONS = [
    ['hg-preset-20', 20],
    ['hg-preset-50', 50],
    ['hg-preset-100', 100],
    ['hg-preset-150', 150]
  ];

  function validRegion(v) {
    var list = Calc.HEATING_GAS.regions, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === v) return v; }
    return 'seoul';
  }
  function validMode(v) { return v === 'meter' ? 'meter' : 'usage'; }
  function validSeason(v) { return v === 'other' ? 'other' : 'winter'; }
  function validDiscount(v) {
    var list = Calc.HEATING_GAS.discounts, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === v) return v; }
    return 'none';
  }

  function currentInput() {
    return {
      region: validRegion(strVal('hg-region')),
      mode: validMode(strVal('hg-mode')),
      usage: val('hg-usage'),
      prev: val('hg-prev'),
      cur: val('hg-cur'),
      corr: val('hg-corr'),
      heat: val('hg-heat'),
      customRate: val('hg-rate'),
      customBase: strVal('hg-base'),
      tempDown: val('hg-temp'),
      discount: validDiscount(strVal('hg-discount')),
      voucher: checked('hg-voucher'),
      season: validSeason(strVal('hg-season'))
    };
  }

  function roundStr(n, digits) {
    var p = Math.pow(10, digits);
    var v = Math.round(UI.parse(String(n)) * p) / p;
    return String(v);
  }

  function contextParams() {
    var i = currentInput();
    var r = Calc.heatingGasCalc(i);
    return {
      region: r.region,
      mode: r.mode,
      usage: roundStr(r.usageM3, 1),
      prev: String(Math.round(i.prev)),
      cur: String(Math.round(i.cur)),
      corr: roundStr(r.corr, 2),
      heat: roundStr(r.heat, 2),
      rate: roundStr(r.rate, 4),
      base: String(Math.round(r.base)),
      tempDown: String(r.tempDown),
      discount: r.discountKey,
      voucher: i.voucher ? '1' : '0',
      season: r.season
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.region != null && q.region !== '') { if ($('hg-region')) { $('hg-region').value = validRegion(String(q.region)); applied = true; } }
    if (q.mode === 'usage' || q.mode === 'meter') { if ($('hg-mode')) { $('hg-mode').value = q.mode; applied = true; } }
    if (q.usage != null && q.usage !== '') { var u = UI.parse(q.usage); if (isFinite(u) && u >= 0 && $('hg-usage')) { $('hg-usage').value = UI.won(u); applied = true; } }
    if (q.prev != null && q.prev !== '') { var pv = UI.parse(q.prev); if (isFinite(pv) && pv >= 0 && $('hg-prev')) { $('hg-prev').value = UI.won(pv); applied = true; } }
    if (q.cur != null && q.cur !== '') { var cv = UI.parse(q.cur); if (isFinite(cv) && cv >= 0 && $('hg-cur')) { $('hg-cur').value = UI.won(cv); applied = true; } }
    if (q.corr != null && q.corr !== '') { var c = UI.parse(q.corr); if (isFinite(c) && c > 0 && $('hg-corr')) { $('hg-corr').value = String(Math.round(c * 100) / 100); applied = true; } }
    if (q.heat != null && q.heat !== '') { var h = UI.parse(q.heat); if (isFinite(h) && h > 0 && $('hg-heat')) { $('hg-heat').value = String(Math.round(h * 100) / 100); applied = true; } }
    if (q.rate != null && q.rate !== '') { var rt = UI.parse(q.rate); if (isFinite(rt) && rt > 0 && $('hg-rate')) { $('hg-rate').value = String(Math.round(rt * 10000) / 10000); applied = true; } }
    if (q.base != null && q.base !== '') { var b = UI.parse(q.base); if (isFinite(b) && b >= 0 && $('hg-base')) { $('hg-base').value = UI.won(b); applied = true; } }
    if (q.tempDown != null && q.tempDown !== '') { var t = UI.parse(q.tempDown); if (isFinite(t) && t >= 0 && $('hg-temp')) { $('hg-temp').value = String(Math.round(t)); applied = true; } }
    if (q.discount != null && q.discount !== '') { if ($('hg-discount')) { $('hg-discount').value = validDiscount(String(q.discount)); applied = true; } }
    if (q.voucher != null && q.voucher !== '') { if ($('hg-voucher')) { $('hg-voucher').checked = (q.voucher === '1' || q.voucher === 'true'); applied = true; } }
    if (q.season === 'winter' || q.season === 'other') { if ($('hg-season')) { $('hg-season').value = q.season; applied = true; } }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function m3Text(n) { return UI.won(Math.round(n * 10) / 10) + ' ㎥'; }
  function num1(n) {
    var v = Math.round(n * 10) / 10;
    var parts = String(v).split('.');
    var head = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.length > 1 ? head + '.' + parts[1] : head;
  }
  function mjText(n) { return num1(n) + ' MJ'; }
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
      if (r && r.valid) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : (r.verdictKey === 'over' ? 'badge--over' : 'badge--warn'));
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function syncVisibility() {
    var mode = validMode(strVal('hg-mode'));
    var region = validRegion(strVal('hg-region'));
    if ($('hg-usage-wrap')) $('hg-usage-wrap').hidden = mode !== 'usage';
    if ($('hg-meter-wrap')) $('hg-meter-wrap').hidden = mode !== 'meter';
    if ($('hg-custom-wrap')) $('hg-custom-wrap').hidden = region !== 'custom';
  }

  function usageRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.usageTable.length; i++) {
      p = r.usageTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td class="is-num">' + UI.won(p.usage) + ' ㎥</td>' +
        '<td class="is-num">' + mjText(p.mj) + '</td><td class="is-num">' + wonText(p.gasCharge) + '</td>' +
        '<td class="is-num">' + wonText(p.base) + '</td><td class="is-num">' + wonText(p.vat) + '</td>' +
        '<td class="is-num">' + wonText(p.total) + '</td></tr>');
    }
    return out.join('');
  }

  function saveRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.saveTable.length; i++) {
      p = r.saveTable[i];
      out.push('<tr' + (p.key === 'temp' && r.tempDown > 0 ? ' class="is-highlight"' : '') + '><td>' + UI.escape(p.label) + '</td>' +
        '<td class="is-num">' + UI.won(p.afterUsage) + ' ㎥</td><td class="is-num">' + wonText(p.afterTotal) + '</td>' +
        '<td class="is-num">' + signedWon(-p.saving) + '</td><td class="is-num">' + signedWon(-p.winterSaving) + '</td></tr>');
    }
    return out.join('');
  }

  function rateCellOf(p) {
    if (p.cookRate != null) return p.cookRate.toFixed(4) + ' / ' + p.rate.toFixed(4);
    return p.rate.toFixed(4);
  }

  function regionRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.regionTable.length; i++) {
      p = r.regionTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td>' + UI.escape(p.label) + '</td><td>' + UI.escape(p.company) + '</td>' +
        '<td class="is-num">' + rateCellOf(p) + '</td><td class="is-num">' + wonText(p.base) + '</td>' +
        '<td class="is-num">' + wonText(p.gasCharge) + '</td><td class="is-num">' + wonText(p.total) + '</td></tr>');
    }
    return out.join('');
  }

  function heroLabelOf(r) {
    if (!r.valid) return '예상 월 도시가스 요금';
    return '예상 월 도시가스 요금 (' + r.regionLabel + ' · ' + (r.season === 'winter' ? '동절기 12~3월' : '기타 월 4~11월') + ')';
  }

  function heroSubOf(r) {
    if (!r.valid) return '월 사용량(㎥)을 입력하면 바로 계산합니다.';
    var s = '사용열량 ' + mjText(r.mj) + ' · 가스 사용료 ' + wonText(r.gasCharge) + ' + 기본요금 ' + wonText(r.base) + ' + 부가세 ' + wonText(r.vat);
    if (r.discountAmt > 0) s += ' − 경감 ' + wonText(r.discountAmt);
    return s;
  }

  function rateNoteOf(r) {
    if (r.region === 'custom') return '직접 입력한 주택용 단가 ' + r.rate.toFixed(4) + '원/MJ·기본요금 ' + wonText(r.base);
    if (r.cookRate != null) return '주택용 취사 ' + r.cookRate.toFixed(4) + '원/MJ(516MJ까지)·난방 ' + r.rate.toFixed(4) + '원/MJ·기본요금 ' + wonText(r.base);
    return '주택용 ' + r.rate.toFixed(4) + '원/MJ(부가세 별도)·기본요금 ' + wonText(r.base);
  }

  function breakdownOf(r) {
    var parts = [];
    parts.push('사용열량 ' + m3Text(r.usageM3) + ' × 보정계수 ' + r.corr + ' × 평균열량 ' + r.heat + ' = ' + mjText(r.mj));
    if (r.cookRate != null) {
      parts.push('가스 사용료 ' + wonText(r.gasCharge) + '(516MJ까지 취사 ' + r.cookRate.toFixed(4) + '원/MJ, 초과분 난방 ' + r.rate.toFixed(4) + '원/MJ)');
    } else {
      parts.push('가스 사용료 ' + wonText(r.gasCharge) + '(' + mjText(r.mj) + ' × ' + r.rate.toFixed(4) + '원/MJ)');
    }
    var tail = '기본요금 ' + wonText(r.base);
    if (r.discountAmt > 0) tail += ' − 요금 경감 ' + wonText(r.discountAmt) + '(' + r.discountLabel + (r.voucherApplied ? ' · 에너지바우처 수급' : '') + ')';
    tail += ' = 과세표준 ' + wonText(r.taxable) + ' · 부가가치세 10% ' + wonText(r.vat);
    parts.push(tail);
    return parts.join(' · ');
  }

  function noteTextOf(r) {
    if (!r.valid) {
      return '월 사용량(㎥)을 입력하면 2026년 12월 주택용 도시가스 단가와 평균열량으로 예상 월 난방비를 계산합니다.';
    }
    return breakdownOf(r) + ' · 예상 월 청구금액 ' + wonText(r.total) + '(1㎥당 평균 ' + num1(r.unitPerM3) + '원) · ' + rateNoteOf(r) +
      ' · 근거: 서울도시가스 가스요금표(2026-12-01 시행)·서울시 물가정보(주택용 22.5268원/MJ)·각 공급사 요금표(2026년 12월) · 평균열량 기본값 42.65 MJ/Nm³(서울도시가스 2026년 10월 조회값 42.648, 고지서 값 입력 권장) · 부가가치세 10% · 사회적 배려대상자 경감은 산업통상부고시 제2026-147호(동절기 12~3월) 기준 · 참고용 추정치입니다.';
  }

  function render() {
    syncVisibility();
    var r = Calc.heatingGasCalc(currentInput());
    last = r;
    setBadge('out-hg-verdict', r);
    UI.text('out-hg-hero-label', heroLabelOf(r));
    UI.text('out-hg-hero', r.valid ? wonText(r.total) : '—');
    UI.text('out-hg-hero-sub', heroSubOf(r));
    UI.text('out-hg-usage', r.valid ? m3Text(r.usageM3) : '—');
    UI.text('out-hg-mj', r.valid ? mjText(r.mj) : '—');
    UI.text('out-hg-charge', r.valid ? wonText(r.gasCharge) : '—');
    UI.text('out-hg-base', wonText(r.base));
    UI.text('out-hg-vat', r.valid ? wonText(r.vat) : '—');
    UI.text('out-hg-discount', r.valid ? (r.discountAmt > 0 ? '−' + wonText(r.discountAmt) : '0원') : '—');
    UI.text('out-hg-unit', r.valid ? num1(r.unitPerM3) + '원/㎥' : '—');
    UI.text('out-hg-temp-month', r.valid ? wonText(r.saveTable[0].saving) : '—');
    UI.text('out-hg-temp-winter', r.valid ? wonText(r.saveTable[0].winterSaving) : '—');
    UI.text('out-hg-accent-label', '예상 월 청구금액 (부가세 포함' + (r.discountAmt > 0 ? ' · 경감 반영' : '') + ')');
    UI.text('out-hg-accent', r.valid ? wonText(r.total) : '—');
    UI.html('hg-usage-body', usageRows(r));
    UI.html('hg-save-body', saveRows(r));
    UI.html('hg-region-body', regionRows(r));
    UI.text('out-hg-note', noteTextOf(r));
    listWarnings('hg-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.regionLabel + ' · ' + m3Text(r.usageM3) + ' · 보정계수 ' + r.corr + ' · 평균열량 ' + r.heat +
      ' · ' + (r.season === 'winter' ? '동절기(12~3월)' : '기타 월(4~11월)');
    lastSummary =
      '[세후지갑 도시가스·난방비]\n' +
      '조건: ' + cond + '\n' +
      '· 사용열량: ' + mjText(r.mj) + ' (사용량 ' + m3Text(r.usageM3) + ' × 보정계수 ' + r.corr + ' × 평균열량 ' + r.heat + ')\n' +
      '· 가스 사용료: ' + wonText(r.gasCharge) + ' (' + rateNoteOf(r) + ')\n' +
      '· 기본요금: ' + wonText(r.base) + (r.discountAmt > 0 ? ' / 요금 경감: −' + wonText(r.discountAmt) + ' (' + r.discountLabel + ')' : '') + '\n' +
      '· 부가가치세 10%: ' + wonText(r.vat) + '\n' +
      '· 예상 월 청구금액: ' + wonText(r.total) + '\n' +
      '· 보일러 ' + r.tempDown + '℃ 낮추면 월 ' + wonText(r.saveTable[0].saving) + ' · 겨울 4개월 ' + wonText(r.saveTable[0].winterSaving) + ' 절약(1℃당 7% 기준)\n' +
      '· 근거: 서울도시가스 가스요금표(2026-12-01 시행)·서울시 물가정보·각 공급사 요금표(2026년 12월) · 산업통상부고시 제2026-147호';
    lastCard = {
      title: '도시가스·난방비',
      subtitle: cond,
      headline: { label: heroLabelOf(r), value: wonText(r.total), sub: heroSubOf(r) },
      rows: [
        { label: '사용열량', value: mjText(r.mj) },
        { label: '가스 사용료', value: wonText(r.gasCharge) },
        { label: '기본요금', value: wonText(r.base) },
        { label: '부가가치세 10%', value: wonText(r.vat) },
        { label: '보일러 ' + r.tempDown + '℃ 낮추면 (월)', value: '−' + wonText(r.saveTable[0].saving) }
      ],
      notes: [
        rateNoteOf(r) + ' · 평균열량 기본값 42.65 MJ/Nm³(고지서 값 입력 권장)',
        '서울도시가스 가스요금표(2026-12-01 시행)·서울시 물가정보·각 공급사 요금표(2026년 12월) · 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(usage) {
    if ($('hg-mode')) $('hg-mode').value = 'usage';
    if ($('hg-usage')) $('hg-usage').value = UI.won(usage);
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('hg-form');
    if (!form) return;

    if ($('hg-usage')) UI.bindNumberInput($('hg-usage'), render);
    if ($('hg-prev')) UI.bindNumberInput($('hg-prev'), render);
    if ($('hg-cur')) UI.bindNumberInput($('hg-cur'), render);
    if ($('hg-base')) UI.bindNumberInput($('hg-base'), render);
    if ($('hg-corr')) UI.bindDecimalInput($('hg-corr'), render);
    if ($('hg-heat')) UI.bindDecimalInput($('hg-heat'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    if (SHARE) {
      SHARE.init({
        page: 'heating-gas-bill.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-heating-gas-bill-' + SHARE.stamp() + '.png'; },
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
