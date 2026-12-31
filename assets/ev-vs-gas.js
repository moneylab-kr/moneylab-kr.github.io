/* =========================================================
   전기차·하이브리드 vs 가솔린 유지비 손익분기 계산기 (ev-vs-gas.html) — 33차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.evVsGasCalc 로만 합니다.
   - 2026년 전기차 보조금 업무처리지침: 국비 중·대형 최대 580만 원·소형 530만 원,
     가격계수 5,300만 원 미만 100% · 5,300만~8,500만 원 미만 50% · 8,500만 원 이상 0%
     (2027년 예고: 5,000만·8,000만 원 — 미확정)
   - 전기차 자동차세 13만 원(정액 10만 + 지방교육세 3만) · 취득세 7%(과세표준 차량가 ÷ 1.1) · 감면 140만 원(2026-12-31까지)
     · 2026-12-29 국회 본회의 통과(지방세특례제한법 대안 2224184)·공포 전(2026-12-31 18시 기준): 2027년 90만·2028~2029년 70만 원(2029-12-31까지)
   - 공공 충전요금 5단계(2026-08-01): 완속 295.0 · 중속 307.2 · 급속 325.6 · 고속급속 348.4 · 초급속 393.1원/kWh
   - 보통휘발유 전국 평균 1,806.19원/L(오피넷 2026-12-27)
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
    ['ev-preset-commute', 'commute'],
    ['ev-preset-long', 'long'],
    ['ev-preset-hybrid', 'hybrid'],
    ['ev-preset-2027', 'plan2027']
  ];

  function validMode(v) { return v === 'hybrid' ? 'hybrid' : 'ev'; }

  function currentInput() {
    return {
      mode: validMode(strVal('ev-mode')),
      annualKm: val('ev-km'),
      gasMileage: val('ev-gas-mileage'),
      gasPrice: val('ev-gas-price'),
      evEfficiency: val('ev-eff'),
      slowShare: val('ev-slow-share'),
      slowPrice: val('ev-slow-price'),
      fastPrice: val('ev-fast-price'),
      hybridMileage: val('ev-hybrid-mileage'),
      gasCarPrice: val('ev-gas-car-price'),
      altCarPrice: val('ev-alt-car-price'),
      subsidyNational: val('ev-sub-national'),
      subsidyLocal: val('ev-sub-local'),
      acqReduction: val('ev-acq-reduce'),
      gasCarTax: val('ev-gas-tax')
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      mode: i.mode,
      km: String(Math.round(i.annualKm)),
      gasm: String(i.gasMileage),
      gasp: String(i.gasPrice),
      eff: String(i.evEfficiency),
      slow: String(Math.round(i.slowShare)),
      slowp: String(i.slowPrice),
      fastp: String(i.fastPrice),
      hybm: String(i.hybridMileage),
      gascarp: String(Math.round(i.gasCarPrice)),
      altcarp: String(Math.round(i.altCarPrice)),
      subn: String(Math.round(i.subsidyNational)),
      subl: String(Math.round(i.subsidyLocal)),
      acqr: String(Math.round(i.acqReduction)),
      gastax: String(Math.round(i.gasCarTax))
    };
  }

  function setDec(id, v) { if ($(id) && isFinite(v) && v >= 0) $(id).value = String(v); }
  function setNum(id, v) { if ($(id) && isFinite(v) && v >= 0) $(id).value = UI.won(v); }

  function applyParams(q) {
    var applied = false;
    if (q.mode && $('ev-mode')) {
      if (q.mode === 'ev' || q.mode === 'hybrid') { $('ev-mode').value = q.mode; applied = true; }
    }
    if (q.km != null && q.km !== '' && $('ev-km')) { var km = UI.parse(q.km); if (isFinite(km) && km >= 0) { $('ev-km').value = UI.won(km); applied = true; } }
    if (q.gasm != null && q.gasm !== '') { setDec('ev-gas-mileage', UI.parse(q.gasm)); applied = true; }
    if (q.gasp != null && q.gasp !== '') { setDec('ev-gas-price', UI.parse(q.gasp)); applied = true; }
    if (q.eff != null && q.eff !== '') { setDec('ev-eff', UI.parse(q.eff)); applied = true; }
    if (q.slow != null && q.slow !== '') { var sl = UI.parse(q.slow); if (isFinite(sl) && sl >= 0) { $('ev-slow-share').value = String(Math.round(sl)); applied = true; } }
    if (q.slowp != null && q.slowp !== '') { setDec('ev-slow-price', UI.parse(q.slowp)); applied = true; }
    if (q.fastp != null && q.fastp !== '') { setDec('ev-fast-price', UI.parse(q.fastp)); applied = true; }
    if (q.hybm != null && q.hybm !== '') { setDec('ev-hybrid-mileage', UI.parse(q.hybm)); applied = true; }
    if (q.gascarp != null && q.gascarp !== '') { var gp = UI.parse(q.gascarp); if (isFinite(gp) && gp >= 0) { $('ev-gas-car-price').value = UI.won(gp); applied = true; } }
    if (q.altcarp != null && q.altcarp !== '') { var ap = UI.parse(q.altcarp); if (isFinite(ap) && ap >= 0) { $('ev-alt-car-price').value = UI.won(ap); applied = true; } }
    if (q.subn != null && q.subn !== '') { var sn = UI.parse(q.subn); if (isFinite(sn) && sn >= 0) { $('ev-sub-national').value = UI.won(sn); applied = true; } }
    if (q.subl != null && q.subl !== '') { var slc = UI.parse(q.subl); if (isFinite(slc) && slc >= 0) { $('ev-sub-local').value = UI.won(slc); applied = true; } }
    if (q.acqr != null && q.acqr !== '') { var ar = UI.parse(q.acqr); if (isFinite(ar) && ar >= 0) { $('ev-acq-reduce').value = UI.won(ar); applied = true; } }
    if (q.gastax != null && q.gastax !== '') { var gt = UI.parse(q.gastax); if (isFinite(gt) && gt >= 0) { $('ev-gas-tax').value = UI.won(gt); applied = true; } }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function signedWon(n) {
    if (n === 0) return '0원';
    return (n > 0 ? '+' : '−') + UI.won(Math.abs(n)) + '원';
  }
  function altName(r) { return r.isEv ? '전기차' : '하이브리드'; }
  function yearsTextOf(y) { return Calc.evYearsTextOf(y); }
  function numText(n) {
    var s = String(Math.round(n * 100) / 100);
    var parts = s.split('.');
    parts[0] = UI.won(parseInt(parts[0], 10) || 0);
    return parts.length > 1 ? parts[0] + '.' + parts[1] : parts[0];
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

  function heroLabelOf(r) {
    if (!r.valid) return '손익분기';
    return '손익분기까지 (' + altName(r) + ' vs 가솔린 · 연 ' + UI.won(r.annualKm) + 'km)';
  }

  function heroValueOf(r) {
    if (!r.valid) return '—';
    if (r.effectiveGap <= 0) return '0년';
    if (r.breakEvenYears === null) return '—';
    return yearsTextOf(r.breakEvenYears) + '년';
  }

  function heroSubOf(r) {
    if (!r.valid) return '주행 조건을 입력하면 바로 계산합니다.';
    if (r.effectiveGap <= 0) return '보조금·감면이 차액을 덮어 구매 즉시 이득입니다.';
    if (r.breakEvenYears === null) return '연간 절감액이 없어 차액을 회수하지 못합니다.';
    return '약 ' + UI.won(r.breakEvenKm) + ' km 주행 · 10년 누적 유지비 이득 ' + signedWon(r.net10);
  }

  function kmRows(r) {
    var out = [], i, t;
    for (i = 0; i < r.kmTable.length; i++) {
      t = r.kmTable[i];
      out.push('<tr' + (t.isCurrent ? ' class="is-highlight"' : '') + '><td class="is-num">' + UI.won(t.km) + ' km</td>' +
        '<td class="is-num">' + signedWon(t.annualSaving) + '</td>' +
        '<td>' + (t.breakEvenYears === null ? '없음' : t.breakEvenText) + '</td>' +
        '<td class="is-num">' + (t.breakEvenKm === null ? '—' : UI.won(t.breakEvenKm) + ' km') + '</td>' +
        '<td class="is-num">' + signedWon(t.net10) + '</td></tr>');
    }
    return out.join('');
  }

  function yearRows(r) {
    var out = [], i, t;
    for (i = 0; i < r.yearTable.length; i++) {
      t = r.yearTable[i];
      out.push('<tr' + (t.isCross ? ' class="is-cross"' : '') + '><td>' + t.year + '년</td>' +
        '<td class="is-num">' + wonText(t.gasCum) + '</td>' +
        '<td class="is-num">' + wonText(t.altCum) + '</td>' +
        '<td class="is-num">' + wonText(t.cumSaving) + '</td>' +
        '<td class="is-num">' + signedWon(t.net) + '</td></tr>');
    }
    return out.join('');
  }

  function noteTextOf(r) {
    if (!r.valid) {
      return '연 주행거리·연비·휘발유 단가를 입력하면 2026~2027년 기준으로 연간 유지비와 손익분기를 계산합니다.' +
        ' · 근거: 2026년 전기차 보조금 업무처리지침·지방세법 제127조 · 지방세특례제한법 제66조·기후에너지환경부 공공 충전요금(2026-08-01)·한국석유공사 오피넷(2026-12-27) · 2026-12-29 기준 참고용 추정치입니다(취득세 감면 2026-12-29 국회 본회의 통과·공포 전, 2026-12-31 18시 기준).';
    }
    var who = altName(r);
    var s = '';
    if (r.isEv) {
      s += '전기차 에너지비 ' + wonText(r.annualAltEnergy) + '(평균 ' + r.blendedPrice.toFixed(2) + '원/kWh = 완속 ' + numText(r.slowPrice) + '원×' + r.slowShare + '% + 급속 ' + numText(r.fastPrice) + '원×' + (100 - r.slowShare) + '% ÷ 전비 ' + r.evEfficiency.toFixed(1) + 'km/kWh × ' + UI.won(r.annualKm) + 'km) · ';
    } else {
      s += '하이브리드 에너지비 ' + wonText(r.annualAltEnergy) + '(' + numText(r.gasPrice) + '원/L ÷ 하이브리드 ' + numText(r.hybridMileage) + 'km/L × ' + UI.won(r.annualKm) + 'km) · ';
    }
    s += '가솔린 ' + wonText(r.annualGasEnergy) + '(' + numText(r.gasPrice) + '원/L ÷ ' + numText(r.gasMileage) + 'km/L × ' + UI.won(r.annualKm) + 'km) · ';
    s += '자동차세 ' + who + ' ' + wonText(r.altCarTax) + ' vs 가솔린 ' + wonText(r.gasCarTax) + ' · ';
    s += '실질 차액 = 차량가 차액 ' + signedWon(r.priceGap) + ' + 취득세 차이 ' + signedWon(r.acqGap) + ' − 보조금 ' + wonText(r.subsidyTotal) + ' = ' + signedWon(r.effectiveGap) + ' · ';
    s += '손익분기 ' + (r.breakEvenYears === null ? '없음' : (yearsTextOf(r.breakEvenYears) + '년(약 ' + UI.won(r.breakEvenKm) + ' km)')) + ' · ';
    s += '근거: 2026년 전기차 보조금 업무처리지침·지방세법 제127조 · 지방세특례제한법 제66조·기후에너지환경부 공공 충전요금(2026-08-01)·한국석유공사 오피넷(2026-12-27) · 2026-12-29 기준 참고용 추정치입니다.';
    return s;
  }

  function syncModeFields(r) {
    UI.show('ev-ev-fields', r.isEv);
    UI.show('ev-subsidy-fields', r.isEv);
    UI.show('ev-hybrid-fields', !r.isEv);
  }

  function render() {
    var r = Calc.evVsGasCalc(currentInput());
    last = r;
    syncModeFields(r);
    setBadge('out-ev-verdict', r);
    UI.text('out-ev-hero-label', heroLabelOf(r));
    UI.text('out-ev-hero', heroValueOf(r));
    UI.text('out-ev-hero-sub', heroSubOf(r));
    UI.text('out-ev-saving-label', '연간 절감액 (가솔린 대비)');
    UI.text('out-ev-alt-energy-label', altName(r) + ' 연간 에너지비');
    UI.text('out-ev-alt-tax-label', altName(r) + ' 연간 자동차세');
    UI.text('out-ev-saving', r.valid ? signedWon(r.annualSaving) : '—');
    UI.text('out-ev-alt-energy', r.valid ? wonText(r.annualAltEnergy) : '—');
    UI.text('out-ev-gas-energy', r.valid ? wonText(r.annualGasEnergy) : '—');
    UI.text('out-ev-alt-tax', r.valid ? wonText(r.altCarTax) : '—');
    UI.text('out-ev-gastax', r.valid ? wonText(r.gasCarTax) : '—');
    UI.text('out-ev-gap', signedWon(r.effectiveGap));
    UI.text('out-ev-breakeven-km', r.breakEvenKm === null ? '—' : UI.won(r.breakEvenKm) + ' km');
    UI.text('out-ev-net10', r.valid ? signedWon(r.net10) : '—');
    UI.text('out-ev-breakeven', heroValueOf(r));
    UI.html('ev-km-body', kmRows(r));
    UI.html('ev-year-body', yearRows(r));
    UI.text('out-ev-note', noteTextOf(r));
    listWarnings('ev-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var who = altName(r);
    var cond = who + ' vs 가솔린 · 연 ' + UI.won(r.annualKm) + 'km · ' +
      (r.isEv ? ('전비 ' + r.evEfficiency + 'km/kWh · 완속 ' + r.slowShare + '%') : ('하이브리드 ' + r.hybridMileage + 'km/L'));
    lastSummary =
      '[세후지갑 전기차·하이브리드 vs 가솔린 유지비]\n' +
      '조건: ' + cond + ' · 가솔린 ' + r.gasMileage + 'km/L · 휘발유 ' + r.gasPrice + '원/L\n' +
      '· ' + who + ' 연간 에너지비: ' + wonText(r.annualAltEnergy) + ' / 가솔린: ' + wonText(r.annualGasEnergy) + '\n' +
      '· 연간 절감액: ' + signedWon(r.annualSaving) + ' (에너지 ' + signedWon(r.energySaving) + ' + 자동차세 ' + signedWon(r.taxSaving) + ')\n' +
      '· 실질 차액: ' + signedWon(r.effectiveGap) + ' (차량가 차이 ' + signedWon(r.priceGap) + ' + 취득세 차이 ' + signedWon(r.acqGap) + ' − 보조금 ' + wonText(r.subsidyTotal) + ')\n' +
      '· ' + r.breakEvenText + ' · 10년 누적 순이익: ' + signedWon(r.net10) + '\n' +
      '· 근거: 2026년 전기차 보조금 업무처리지침 · 자동차세 13만 원 · 공공 충전요금 5단계(2026-08-01) · 오피넷 휘발유 1,806.19원/L(2026-12-27)';
    lastCard = {
      title: '전기차·하이브리드 vs 가솔린 유지비',
      subtitle: cond,
      headline: { label: heroLabelOf(r), value: heroValueOf(r), sub: heroSubOf(r) },
      rows: [
        { label: '연간 절감액 (가솔린 대비)', value: signedWon(r.annualSaving) },
        { label: who + ' 연간 에너지비', value: wonText(r.annualAltEnergy) },
        { label: '가솔린 연간 에너지비', value: wonText(r.annualGasEnergy) },
        { label: '실질 차액 (가격+취득세−보조금)', value: signedWon(r.effectiveGap) },
        { label: '손익분기 주행거리', value: r.breakEvenKm === null ? '—' : (UI.won(r.breakEvenKm) + ' km') }
      ],
      notes: [
        '2026년 전기차 보조금 업무처리지침 · 자동차세 13만 원 · 공공 충전요금 5단계(2026-08-01) · 오피넷 휘발유 1,806.19원/L(2026-12-27)',
        '2026-12-29 기준 참고용 추정치입니다. 전기차 취득세 감면은 2026년 140만·2027년 90만·2028~2029년 70만 원(2026-12-29 국회 본회의 통과·공포 전, 2026-12-31 18시 기준).'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(key) {
    var list = Calc.EV_VS_GAS.presets, p = null, i;
    for (i = 0; i < list.length; i++) {
      if (list[i].key === key) { p = list[i]; break; }
    }
    if (!p) return;
    if ($('ev-mode')) $('ev-mode').value = p.mode;
    if ($('ev-km')) $('ev-km').value = UI.won(p.annualKm);
    if ($('ev-gas-mileage')) $('ev-gas-mileage').value = String(p.gasMileage);
    if ($('ev-gas-price')) $('ev-gas-price').value = String(p.gasPrice);
    if ($('ev-eff')) $('ev-eff').value = Number(p.evEfficiency).toFixed(1);
    if ($('ev-slow-share')) $('ev-slow-share').value = String(p.slowShare);
    if ($('ev-slow-price')) $('ev-slow-price').value = Number(p.slowPrice).toFixed(1);
    if ($('ev-fast-price')) $('ev-fast-price').value = Number(p.fastPrice).toFixed(1);
    if ($('ev-hybrid-mileage')) $('ev-hybrid-mileage').value = String(p.hybridMileage);
    if ($('ev-gas-car-price')) $('ev-gas-car-price').value = UI.won(p.gasCarPrice);
    if ($('ev-alt-car-price')) $('ev-alt-car-price').value = UI.won(p.altCarPrice);
    if ($('ev-sub-national')) $('ev-sub-national').value = UI.won(p.subsidyNational);
    if ($('ev-sub-local')) $('ev-sub-local').value = UI.won(p.subsidyLocal);
    if ($('ev-acq-reduce')) $('ev-acq-reduce').value = UI.won(p.acqReduction);
    if ($('ev-gas-tax')) $('ev-gas-tax').value = UI.won(p.gasCarTax);
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('ev-form');
    if (!form) return;

    ['ev-km', 'ev-slow-share', 'ev-gas-car-price', 'ev-alt-car-price', 'ev-sub-national', 'ev-sub-local', 'ev-acq-reduce', 'ev-gas-tax'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    ['ev-gas-mileage', 'ev-gas-price', 'ev-eff', 'ev-slow-price', 'ev-fast-price', 'ev-hybrid-mileage'].forEach(function (id) {
      if ($(id)) UI.bindDecimalInput($(id), render);
    });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    if (SHARE) {
      SHARE.init({
        page: 'ev-vs-gas.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-ev-vs-gas-' + SHARE.stamp() + '.png'; },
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
