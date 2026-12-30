/* =========================================================
   K-패스(모두의카드)·기후동행패스 교통비 비교 계산기 (kpass-compare.html) — 37차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.kpassCalc 로만 합니다.
   - 모두의카드(옛 K-패스, 2026-01 개편): 정률형 20~53.3% / 정액형(일반형·플러스형) 기준금액 초과분 전액 환급
     · 시스템이 정률형·정액형 중 가장 큰 금액을 자동 적용, 월 15회 이상(가입 첫 달 예외), 최대한도 없음
     · 수도권 기준금액(2026-10 이용분부터): 일반 62,000/100,000 · 청년·2자녀·어르신 55,000/90,000 · 3자녀 이상·저소득 45,000/80,000
   - 기후동행패스(서울, 2026-09-01): 모두의카드 + 서울 혜택 — 청년 만 39세까지, 따릉이 30일 정기권 3,000원(2026-12-21~),
     제대군인 청년 할인(2027-01-01~, 만 40~42세). 기후동행카드 30일권은 2026-09-30 종료(단기권 1·2·3·5·7일권만 유지)
   - The 경기패스(경기): 청년 19~39세, 가평·연천 우대, 2027-01-01 청소년 교통비 지원 통합(월 2만 원 최저 보장)
   - 인천 i-패스(인천): 청년 19~39세, 강화·옹진 우대, i+차비드림(출생가구 부모 50~70%)
   - 출퇴근 시차시간대(+30%p)는 2026-12-31 이용분까지 확정, 2027년은 상시화 방침(세부 공고 전)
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

  var SHORT_TYPE = {
    general: '일반 국민', teen: '청소년', youth: '청년 19~34세', youth39: '청년 35~39세',
    senior: '어르신', multi2: '2자녀', multi3: '3자녀 이상', low: '저소득'
  };

  function validRegion(v) {
    var list = Calc.K_PASS.regions, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === v) return v; }
    return 'seoul';
  }
  function validType(v) {
    var list = Calc.K_PASS.types, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === v) return v; }
    return 'general';
  }
  function validMode(v) { return v === 'amount' ? 'amount' : 'rides'; }

  function currentInput() {
    return {
      region: validRegion(strVal('kp-region')),
      type: validType(strVal('kp-type')),
      mode: validMode(strVal('kp-mode')),
      fare: val('kp-fare'),
      rides: val('kp-rides'),
      amount: val('kp-amount'),
      wide: checked('kp-wide'),
      bike: checked('kp-bike'),
      offpeak: checked('kp-offpeak')
    };
  }

  function roundStr(n, digits) {
    var p = Math.pow(10, digits);
    var v = Math.round(UI.parse(String(n)) * p) / p;
    return String(v);
  }

  function contextParams() {
    var i = currentInput();
    var r = Calc.kpassCalc(i);
    return {
      region: r.region,
      type: r.type,
      mode: r.mode,
      fare: roundStr(r.fare, 0),
      rides: String(r.ridesRaw),
      amount: String(Math.round(r.amount)),
      wide: i.wide ? '1' : '0',
      bike: i.bike ? '1' : '0',
      offpeak: i.offpeak ? '1' : '0'
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.region != null && q.region !== '') { if ($('kp-region')) { $('kp-region').value = validRegion(String(q.region)); applied = true; } }
    if (q.type != null && q.type !== '') { if ($('kp-type')) { $('kp-type').value = validType(String(q.type)); applied = true; } }
    if (q.mode === 'rides' || q.mode === 'amount') { if ($('kp-mode')) { $('kp-mode').value = q.mode; applied = true; } }
    if (q.fare != null && q.fare !== '') { var f = UI.parse(q.fare); if (isFinite(f) && f >= 0 && $('kp-fare')) { $('kp-fare').value = UI.won(f); applied = true; } }
    if (q.rides != null && q.rides !== '') { var rd = UI.parse(q.rides); if (isFinite(rd) && rd >= 0 && $('kp-rides')) { $('kp-rides').value = UI.won(rd); applied = true; } }
    if (q.amount != null && q.amount !== '') { var am = UI.parse(q.amount); if (isFinite(am) && am >= 0 && $('kp-amount')) { $('kp-amount').value = UI.won(am); applied = true; } }
    if (q.wide != null && q.wide !== '') { if ($('kp-wide')) { $('kp-wide').checked = (q.wide === '1' || q.wide === 'true'); applied = true; } }
    if (q.bike != null && q.bike !== '') { if ($('kp-bike')) { $('kp-bike').checked = (q.bike === '1' || q.bike === 'true'); applied = true; } }
    if (q.offpeak != null && q.offpeak !== '') { if ($('kp-offpeak')) { $('kp-offpeak').checked = (q.offpeak === '1' || q.offpeak === 'true'); applied = true; } }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }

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
    var mode = validMode(strVal('kp-mode'));
    if ($('kp-rides-wrap')) $('kp-rides-wrap').hidden = mode !== 'rides';
    if ($('kp-amount-wrap')) $('kp-amount-wrap').hidden = mode !== 'amount';
  }

  function typeTextOf(r) {
    var s = SHORT_TYPE[r.type] || r.typeLabel;
    return s;
  }

  function condOf(r) {
    var parts = [r.regionLabel, typeTextOf(r)];
    if (r.mode === 'rides') parts.push('월 ' + r.ridesRaw + '회 × ' + wonText(r.fare));
    else parts.push('월 교통비 ' + wonText(r.spend));
    if (r.wide) parts.push('광역·GTX 포함');
    if (r.bike) parts.push('따릉이');
    if (r.offpeak) parts.push('시차시간 +30%p');
    return parts.join(' · ');
  }

  function heroLabelOf(r) {
    if (!r.valid) return '예상 월 실질 부담액';
    if (!r.eligible) return '예상 월 실질 부담액 (월 15회 미만 · 환급 없음)';
    return '예상 월 실질 부담액 (' + r.bestLabel + ' · ' + typeTextOf(r) + ' ' + r.rateEff + '%)';
  }

  function heroSubOf(r) {
    if (!r.valid) return '월 교통비를 입력하면 바로 비교합니다.';
    if (!r.eligible) return '월 교통비 ' + wonText(r.spend) + ' · 월 15회 미만이라 모든 카드에서 환급 0원';
    var s = '월 교통비 ' + wonText(r.spend) + ' − 환급 ' + wonText(r.refund);
    if (r.bike && r.bikeCost > 0) s += ' + 따릉이 ' + wonText(r.bikeCost);
    s += ' · 연 ' + wonText(r.annualSaving) + ' 절약 · 정액형 손익분기 ' + wonText(r.breakEven) + ' 이상';
    return s;
  }

  function noteTextOf(r) {
    if (!r.valid) {
      return '월 교통비(또는 1회 평균 요금×월 횟수)를 입력하면 모두의카드·기후동행패스·The 경기패스·인천 i-패스의 정률형·정액형 환급을 비교합니다. 2026년 12월 기준.';
    }
    var parts = [];
    parts.push('월 교통비 ' + wonText(r.spend));
    if (r.mode === 'rides') parts.push('(' + r.ridesRaw + '회 × ' + wonText(r.fare) + ')');
    parts.push('· 유형 ' + r.typeLabel + ' · 정률 ' + r.rateEff + '%' + (r.offpeak ? '(시차시간 +30%p)' : ''));
    parts.push('· 정률형 환급 ' + wonText(r.rateRefund) + ' · 정액형 환급 ' + wonText(r.flatRefund) + '(기준금액 ' + wonText(r.threshold) + (r.wide ? ' · 플러스형' : ' · 일반형') + ' 초과분)');
    parts.push('· 적용 환급 ' + wonText(r.refund) + '(' + r.bestLabel + ' · ' + r.methodLabel + ')');
    parts.push('· 월 실질 부담 ' + wonText(r.total) + ' · 연간 절약 ' + wonText(r.annualSaving) + ' · 정액형 손익분기 ' + wonText(r.breakEven) + ' 이상');
    parts.push('· 기후동행패스(서울) · The 경기패스(경기) · 인천 i-패스(인천) · 모두의카드는 2026년 12월 기준(모두의카드 안내문·서울시 2026-12-16 보도자료·경기도·인천광역시 안내) · 참고용 추정치입니다.');
    return parts.join(' ');
  }

  function optionRows(r) {
    var out = [], i, p, sub;
    for (i = 0; i < r.options.length; i++) {
      p = r.options[i];
      sub = p.sub + (p.isBest ? ' · 최적' : '') + (p.applicable ? '' : ' · 거주지 아님(참고)');
      out.push('<tr' + (p.isBest ? ' class="is-highlight"' : '') + '><td><strong>' + UI.escape(p.label) + '</strong><br><span style="font-size:.78rem;color:var(--muted)">' + UI.escape(sub) + '</span></td>' +
        '<td>' + UI.escape(p.key === 'base' ? '—' : (p.methodLabel + ' · ' + p.rateEff + '%')) + '</td>' +
        '<td class="is-num">' + (p.key === 'base' ? '—' : wonText(p.refund)) + '</td>' +
        '<td class="is-num">' + wonText(p.total) + '</td>' +
        '<td class="is-num">' + wonText(p.annualSaving) + '</td>' +
        '<td class="is-num">' + (p.key === 'base' ? '—' : wonText(p.breakEven)) + '</td></tr>');
    }
    return out.join('');
  }

  function spendRows(r) {
    var out = [], i, p, label;
    label = r.wide ? '정액형 (플러스형)' : '정액형 (일반형)';
    for (i = 0; i < r.spendTable.length; i++) {
      p = r.spendTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td class="is-num">' + UI.won(p.spend) + '원</td>' +
        '<td class="is-num">' + wonText(p.rateRefund) + '</td>' +
        '<td class="is-num">' + wonText(p.flatRefund) + '</td>' +
        '<td class="is-num">' + wonText(p.refund) + '</td>' +
        '<td class="is-num">' + wonText(p.net) + '</td></tr>');
    }
    return out.join('');
  }

  function typeRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.typeTable.length; i++) {
      p = r.typeTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td>' + UI.escape(p.label) + '</td>' +
        '<td class="is-num">' + p.rateEff + '%</td>' +
        '<td class="is-num">' + wonText(p.threshold) + '</td>' +
        '<td class="is-num">' + wonText(p.refund) + '</td>' +
        '<td class="is-num">' + wonText(p.net) + '</td></tr>');
    }
    return out.join('');
  }

  function regionRows(r) {
    var out = [], i, p;
    for (i = 0; i < r.regionTable.length; i++) {
      p = r.regionTable[i];
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td>' + UI.escape(p.label) + '</td>' +
        '<td>' + UI.escape(p.pass) + '</td>' +
        '<td class="is-num">' + p.rateEff + '%</td>' +
        '<td class="is-num">' + wonText(p.threshold) + '</td>' +
        '<td class="is-num">' + wonText(p.refund) + '</td>' +
        '<td class="is-num">' + wonText(p.net) + '</td></tr>');
    }
    return out.join('');
  }

  function render() {
    syncVisibility();
    var r = Calc.kpassCalc(currentInput());
    last = r;
    setBadge('out-kp-verdict', r);
    UI.text('out-kp-hero-label', heroLabelOf(r));
    UI.text('out-kp-hero', r.valid ? wonText(r.total) : '—');
    UI.text('out-kp-hero-sub', heroSubOf(r));
    UI.text('out-kp-spend', r.valid ? wonText(r.spend) : '—');
    UI.text('out-kp-rides', r.mode === 'rides' ? r.ridesRaw + '회 · ' + (r.eligible ? '15회 충족' : '15회 미만') : '— (금액 입력)');
    UI.text('out-kp-type', typeTextOf(r) + ' · ' + r.rate + '%' + (r.offpeak ? ' (+30%p)' : ''));
    UI.text('out-kp-rate-refund', (r.valid && r.eligible) ? wonText(r.rateRefund) : '—');
    UI.text('out-kp-flat-refund', (r.valid && r.eligible) ? wonText(r.flatRefund) : '—');
    UI.text('out-kp-refund', r.valid ? wonText(r.refund) : '—');
    UI.text('out-kp-net-label', r.bike ? '월 실질 부담액 (따릉이 포함)' : '월 실질 부담액');
    UI.text('out-kp-net', r.valid ? wonText(r.total) : '—');
    UI.text('out-kp-annual', r.valid ? wonText(r.annualSaving) : '—');
    UI.text('out-kp-breakeven', (r.valid && r.eligible) ? wonText(r.breakEven) + ' 이상' : '—');
    UI.text('out-kp-bike', r.bikeSaving > 0 ? wonText(r.bikeSaving) : '—');
    UI.text('out-kp-best-label', r.valid ? '최적 제도' : '최적 제도');
    UI.text('out-kp-best', r.valid && r.eligible ? r.bestLabel : (r.valid ? '환급 없음' : '—'));
    UI.html('kp-option-body', optionRows(r));
    UI.html('kp-spend-body', spendRows(r));
    UI.html('kp-type-body', typeRows(r));
    UI.html('kp-region-body', regionRows(r));
    UI.text('out-kp-note', noteTextOf(r));
    listWarnings('kp-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = condOf(r);
    var optLine = r.options.map(function (o) { return o.label + ' ' + wonText(o.total) + (o.applicable ? '' : '(참고)'); }).join(' / ');
    lastSummary =
      '[세후지갑 K-패스·기후동행 비교]\n' +
      '조건: ' + cond + '\n' +
      '· 월 교통비: ' + wonText(r.spend) + (r.mode === 'rides' ? ' (' + r.ridesRaw + '회 × ' + wonText(r.fare) + ')' : '') + '\n' +
      '· 유형: ' + r.typeLabel + ' · 정률 ' + r.rateEff + '%' + (r.offpeak ? ' (시차시간 +30%p)' : '') + '\n' +
      '· 최적 제도: ' + (r.eligible ? r.bestLabel : '환급 없음(월 15회 미만)') + '\n' +
      '· 월 환급액: ' + wonText(r.refund) + ' (' + r.methodLabel + ') · 월 실질 부담: ' + wonText(r.total) + '\n' +
      '· 연간 절약액: ' + wonText(r.annualSaving) + ' · 정액형 손익분기: ' + wonText(r.breakEven) + ' 이상\n' +
      '· 월 부담 비교: ' + optLine + '\n' +
      '· 근거: 모두의카드 안내문(2026-12)·서울시 기후동행패스(2026-12-16)·The 경기패스·인천 i-패스 · 2026-12-30 기준';
    lastCard = {
      title: 'K-패스·기후동행 비교',
      subtitle: cond,
      headline: { label: heroLabelOf(r), value: wonText(r.total), sub: heroSubOf(r) },
      rows: [
        { label: '월 교통비', value: wonText(r.spend) },
        { label: '최종 환급액 (' + r.bestLabel + ')', value: wonText(r.refund) },
        { label: '월 실질 부담', value: wonText(r.total) },
        { label: '연간 절약액', value: wonText(r.annualSaving) },
        { label: '정액형 손익분기', value: wonText(r.breakEven) + ' 이상' }
      ],
      notes: [
        r.typeLabel + ' · 정률 ' + r.rateEff + '% · ' + r.methodLabel + ' · 기준금액 ' + wonText(r.threshold),
        '모두의카드 안내문·서울시 기후동행패스·The 경기패스·인천 i-패스 (2026-12-30 기준) · 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(p) {
    if ($('kp-region')) $('kp-region').value = p.region;
    if ($('kp-type')) $('kp-type').value = p.type;
    if ($('kp-mode')) $('kp-mode').value = p.mode;
    if ($('kp-fare')) $('kp-fare').value = UI.won(p.fare);
    if ($('kp-rides')) $('kp-rides').value = UI.won(p.rides);
    if ($('kp-wide')) $('kp-wide').checked = !!p.wide;
    if ($('kp-bike')) $('kp-bike').checked = !!p.bike;
    if ($('kp-offpeak')) $('kp-offpeak').checked = !!p.offpeak;
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('kp-form');
    if (!form) return;

    if ($('kp-fare')) UI.bindNumberInput($('kp-fare'), render);
    if ($('kp-rides')) UI.bindNumberInput($('kp-rides'), render);
    if ($('kp-amount')) UI.bindNumberInput($('kp-amount'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    var presets = Calc.K_PASS.presets, i;
    var PRESET_IDS = {
      seoul44: 'kp-preset-seoul44',
      youth60: 'kp-preset-youth60',
      gyeonggiwide: 'kp-preset-gyeonggiwide',
      out20: 'kp-preset-out20'
    };
    for (i = 0; i < presets.length; i++) {
      (function (p) {
        var btn = $(PRESET_IDS[p.key]);
        if (btn) btn.addEventListener('click', function () { applyPreset(p); });
      })(presets[i]);
    }

    if (SHARE) {
      SHARE.init({
        page: 'kpass-compare.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-kpass-compare-' + SHARE.stamp() + '.png'; },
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
