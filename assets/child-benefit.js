/* =========================================================
   출산·육아 정부지원금 통합 타임라인 계산기 (child-benefit.html) — 40차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.childBenefitCalc 로만 합니다.
   - 현행(2026-12-31 이전 출생아): 첫만남이용권 200·300만 + 부모급여 0세 100만·1세 50만
     (어린이집 이용 시 차액 0세 41만 6,000원·1세 0원) + 아동수당 10만(+지역 가산) + 가정양육수당 10만
   - 2027 개편안(2027-01-01 이후 출생아, 예산 통과·본회의 의결 대기): 아동기본수당 20·30만 + 가정보육 가산금 30만
     + 아이맞이지원금 1,000·1,200·1,500만(+우대 500만, 분기 4회) + 가정양육수당 10만
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function strVal(id) { return $(id) ? String($(id).value == null ? '' : $(id).value) : ''; }
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var PRESET_BUTTONS = [
    ['cb-preset-cur-first', 'cur-first'],
    ['cb-preset-cur-center', 'cur-center'],
    ['cb-preset-new-first', 'new-first'],
    ['cb-preset-new-second', 'new-second']
  ];

  function validRank(v) { return (v === 'second' || v === 'third') ? v : 'first'; }
  function validYear(v) { return String(v) === '2026' ? 2026 : 2027; }
  function validMonth(v) { var m = Math.round(UI.parse(v)); if (m < 1) m = 1; if (m > 12) m = 12; return m; }
  function validCare(v) { return v === 'center' ? 'center' : 'home'; }
  function validRegion(v) { return (v === 'nonmetro' || v === 'priority' || v === 'special') ? v : 'metro'; }
  function validCareFrom(v) { var n = Math.round(UI.parse(v)); if (n < 0) n = 0; if (n > 155) n = 155; return n; }
  function validLocal(v) { var n = Math.round(UI.parse(v)); if (n < 0) n = 0; if (n > 100000000) n = 100000000; return n; }

  function currentInput() {
    return {
      rank: validRank(strVal('cb-rank')),
      year: validYear(strVal('cb-year')),
      month: validMonth(strVal('cb-month')),
      care: validCare(strVal('cb-care')),
      careFrom: validCareFrom(strVal('cb-carefrom')),
      region: validRegion(strVal('cb-region')),
      voucher: isChecked('cb-voucher'),
      local: validLocal(strVal('cb-local'))
    };
  }

  function contextParams() {
    var r = Calc.childBenefitCalc(currentInput());
    return {
      rank: r.rank,
      year: String(r.year),
      month: String(r.month),
      care: r.care,
      careFrom: r.care === 'center' ? String(r.careFrom) : String(validCareFrom(strVal('cb-carefrom'))),
      region: r.region,
      voucher: r.voucher ? '1' : '0',
      local: String(r.local)
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.rank === 'first' || q.rank === 'second' || q.rank === 'third') { if ($('cb-rank')) { $('cb-rank').value = q.rank; applied = true; } }
    if (String(q.year) === '2026' || String(q.year) === '2027') { if ($('cb-year')) { $('cb-year').value = String(q.year); applied = true; } }
    if (q.month != null && q.month !== '') { var mo = Math.round(UI.parse(q.month)); if (isFinite(mo) && mo >= 1 && mo <= 12 && $('cb-month')) { $('cb-month').value = String(mo); applied = true; } }
    if (q.care === 'home' || q.care === 'center') { if ($('cb-care')) { $('cb-care').value = q.care; applied = true; } }
    if (q.careFrom != null && q.careFrom !== '') { var cf = Math.round(UI.parse(q.careFrom)); if (isFinite(cf) && cf >= 0 && cf <= 155 && $('cb-carefrom')) { $('cb-carefrom').value = String(cf); applied = true; } }
    if (q.region === 'metro' || q.region === 'nonmetro' || q.region === 'priority' || q.region === 'special') { if ($('cb-region')) { $('cb-region').value = q.region; applied = true; } }
    if (q.voucher != null && q.voucher !== '') { if ($('cb-voucher')) { $('cb-voucher').checked = (String(q.voucher) === '1' || String(q.voucher) === 'true'); applied = true; } }
    if (q.local != null && q.local !== '') { var lo = Math.round(UI.parse(q.local)); if (isFinite(lo) && lo >= 0 && lo <= 100000000 && $('cb-local')) { $('cb-local').value = UI.won(lo); applied = true; } }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function manText(n) { return UI.won(n) + '원'; }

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
    var care = validCare(strVal('cb-care'));
    if ($('cb-carefrom-wrap')) $('cb-carefrom-wrap').hidden = care !== 'center';
  }

  function heroLabelOf(r) {
    return '총 누적 수령액 (0~155개월 · 중앙정부 기준)';
  }

  function heroSubOf(r) {
    if (!r.valid) return '출생 연월과 순위를 확인하면 바로 계산합니다.';
    var parts = [];
    parts.push(r.welcomeLabel + ' ' + wonText(r.totalWelcome));
    if (r.totalParent > 0) parts.push('부모급여 ' + wonText(r.totalParent));
    parts.push(r.basicLabel + ' ' + wonText(r.totalBasic));
    if (r.totalBonus > 0) parts.push('가정보육 가산금 ' + wonText(r.totalBonus));
    if (r.totalCare > 0) parts.push('가정양육수당 ' + wonText(r.totalCare));
    return parts.join(' + ');
  }

  function regimeTextOf(r) {
    return r.reform ? '2027 개편안 (의결 대기)' : '현행 제도 (확정)';
  }

  function birthRankTextOf(r) {
    return r.birthLabel + ' · ' + r.rankLabel;
  }

  function noteTextOf(r) {
    if (!r.valid) return '출생 연월과 출생 순위를 고르면 첫만남이용권·부모급여·아동수당·가정양육수당 타임라인을 계산합니다.';
    var s = r.birthLabel + ' 출생 · ' + r.rankLabel + ' · ' + r.regimeLabel +
      ' · 첫만남·아이맞이 ' + wonText(r.totalWelcome) +
      ' · 부모급여 ' + wonText(r.totalParent) +
      ' · ' + r.basicLabel + ' ' + wonText(r.totalBasic);
    if (r.totalBonus > 0) s += ' · 가정보육 가산금 ' + wonText(r.totalBonus);
    s += ' · 가정양육수당 ' + wonText(r.totalCare) + ' (' + UI.won(r.careMonths) + '개월)' +
      ' = 총 누적 ' + wonText(r.grandTotal) +
      ' · 첫 해 ' + wonText(r.firstYear) + ' / 둘째 해 ' + wonText(r.secondYear);
    if (r.care === 'center') {
      s += ' · 어린이집·유치원 ' + UI.won(r.careFrom) + '개월부터 이용(부모급여 차액 0세 41만 6,000원·1세 0원, 보육료 별도 지원)';
    } else {
      s += ' · 가정 양육(가정양육수당 ' + UI.won(r.careMonths) + '개월)';
    }
    s += ' · 지역: ' + r.regionLabel + ' · 아동수당/아동기본수당 ' + UI.won(r.basicMonths) + '개월(13세 생일 도래 달의 전달까지)';
    if (r.local > 0) s += ' · 지자체 출산축하금 직접 입력 ' + wonText(r.local) + ' (별도 표시)';
    if (r.reform) {
      s += ' · 2027 개편안: 아동기본수당 기본지역 월 20만·우대지역 월 30만(절반 현금·절반 지역사랑상품권 등), 0~1세 가정보육 가산금 월 30만, 아이맞이지원금 첫째 1,000만·둘째 1,200만·셋째 이상 1,500만(우대 +500만, 분기 4회) — 2027년 예산 통과(2026-12-02), 아동수당법 개정안(2224172)은 2026-12-31 18시 기준 본회의 의결 대기(국회 계류)';
    } else {
      s += ' · 현행: 첫만남이용권 첫째 200만·둘째 이상 300만(2년 사용), 부모급여 0세 월 100만·1세 월 50만(어린이집 차액 0세 41만 6,000원·1세 0원), 아동수당 월 10만(수도권 10만·비수도권 10만 5,000원·인구감소 우대 11만·특별 12만, 상품권 +1만), 가정양육수당 24~86개월 미만 월 10만';
    }
    s += ' · ' + r.asOf + ' 기준 참고용 추정치이며 실제 지급액·시행 시기는 보건복지부·복지로·지자체 안내를 따르세요.';
    return s;
  }

  function partText(r, m) {
    var parts = [];
    if (m.welcome > 0) parts.push((r.reform ? '아이맞이지원금' : '첫만남이용권') + ' ' + UI.won(m.welcome));
    if (m.parent > 0) parts.push((m.inCenter ? '부모급여 차액' : '부모급여') + ' ' + UI.won(m.parent));
    if (m.basic > 0) parts.push((r.reform ? '아동기본수당' : '아동수당') + ' ' + UI.won(m.basic));
    if (m.bonus > 0) parts.push('가정보육 가산금 ' + UI.won(m.bonus));
    if (m.care > 0) parts.push('가정양육수당 ' + UI.won(m.care));
    return parts.length ? parts.join(' · ') : '—';
  }

  function yearRows(r) {
    var out = [], i, y, parts;
    for (i = 0; i < r.yearTable.length; i++) {
      y = r.yearTable[i];
      parts = [];
      if (y.welcome > 0) parts.push((r.reform ? '아이맞이지원금' : '첫만남이용권') + ' ' + UI.won(y.welcome));
      if (y.parent > 0) parts.push('부모급여 ' + UI.won(y.parent));
      if (y.basic > 0) parts.push((r.reform ? '아동기본수당' : '아동수당') + ' ' + UI.won(y.basic));
      if (y.bonus > 0) parts.push('가정보육 가산금 ' + UI.won(y.bonus));
      if (y.care > 0) parts.push('가정양육수당 ' + UI.won(y.care));
      out.push('<tr><td>' + y.age + '세</td><td>' + y.fromYm + ' ~ ' + y.toYm + '</td><td>' + parts.join(' · ') + '</td>' +
        '<td class="is-num">' + wonText(y.total) + '</td><td class="is-num">' + wonText(y.cumulative) + '</td></tr>');
    }
    return out.join('');
  }

  function monthRows(r) {
    var out = [], i, m;
    for (i = 0; i < r.months.length; i++) {
      m = r.months[i];
      out.push('<tr><td class="is-num">' + m.m + '개월</td><td>' + m.age + '세</td><td>' + m.ym + '</td>' +
        '<td>' + partText(r, m) + '</td><td class="is-num">' + wonText(m.total) + '</td><td class="is-num">' + wonText(m.cumulative) + '</td></tr>');
    }
    return out.join('');
  }

  function presetRows(r) {
    var out = [], i, p, cond;
    for (i = 0; i < r.presetTable.length; i++) {
      p = r.presetTable[i];
      cond = p.birthLabel + ' 출생 · ' + p.rankLabel + ' · ' + (p.care === 'center' ? (p.careFrom + '개월부터 어린이집·유치원') : '가정 양육');
      out.push('<tr><td>' + UI.escape(p.label) + '</td><td>' + UI.escape(cond) + '</td><td>' + (p.regime === 'reform' ? '2027 개편안' : '현행') + '</td>' +
        '<td class="is-num">' + wonText(p.welcome) + '</td><td class="is-num">' + wonText(p.income) + '</td>' +
        '<td class="is-num">' + wonText(p.careAllow) + '</td><td class="is-num">' + wonText(p.total) + '</td></tr>');
    }
    return out.join('');
  }

  function rankRows(r) {
    var out = [], i, p, diff;
    for (i = 0; i < r.rankTable.length; i++) {
      p = r.rankTable[i];
      diff = p.diff > 0 ? '+' + wonText(p.diff) : '—';
      out.push('<tr' + (p.isCurrent ? ' class="is-highlight"' : '') + '><td>' + p.label + '</td>' +
        '<td class="is-num">' + wonText(p.welcome) + '</td><td class="is-num">' + wonText(p.total) + '</td>' +
        '<td class="is-num">' + diff + '</td></tr>');
    }
    return out.join('');
  }

  function regimeRows(r) {
    var out = [], i, p, diff;
    for (i = 0; i < r.regimeTable.length; i++) {
      p = r.regimeTable[i];
      diff = i === 0 ? '—' : (p.diff >= 0 ? '+' + wonText(p.diff) : '-' + wonText(-p.diff));
      out.push('<tr' + (p.regime === r.regime ? ' class="is-highlight"' : '') + '><td>' + UI.escape(p.label) + '</td>' +
        '<td class="is-num">' + wonText(p.welcome) + '</td><td class="is-num">' + wonText(p.income) + '</td>' +
        '<td class="is-num">' + wonText(p.care) + '</td><td class="is-num">' + wonText(p.total) + '</td>' +
        '<td class="is-num">' + diff + '</td></tr>');
    }
    return out.join('');
  }

  function render() {
    syncVisibility();
    var r = Calc.childBenefitCalc(currentInput());
    last = r;
    setBadge('out-cb-verdict', r);
    UI.text('out-cb-hero-label', heroLabelOf(r));
    UI.text('out-cb-hero', r.valid ? wonText(r.grandTotal) : '—');
    UI.text('out-cb-hero-sub', heroSubOf(r));
    UI.text('out-cb-regime', regimeTextOf(r));
    UI.text('out-cb-birth', birthRankTextOf(r));
    UI.text('out-cb-welcome-label', r.welcomeLabel);
    UI.text('out-cb-welcome', wonText(r.totalWelcome));
    UI.text('out-cb-parent', wonText(r.totalParent));
    UI.text('out-cb-basic-label', r.basicLabel + ' (0~155개월)');
    UI.text('out-cb-basic', wonText(r.totalBasic));
    UI.text('out-cb-bonus', wonText(r.totalBonus));
    UI.text('out-cb-care', wonText(r.totalCare));
    UI.text('out-cb-y1', wonText(r.firstYear));
    UI.text('out-cb-y2', wonText(r.secondYear));
    UI.text('out-cb-mid', wonText(r.midYears));
    UI.text('out-cb-late', wonText(r.lateYears));
    UI.text('out-cb-local', wonText(r.local));
    UI.text('out-cb-total-local', wonText(r.grandWithLocal));
    UI.text('out-cb-care-label', '가정양육수당 (' + UI.won(r.careMonths) + '개월)');
    UI.html('cb-year-body', yearRows(r));
    UI.html('cb-month-body', monthRows(r));
    UI.html('cb-preset-body', presetRows(r));
    UI.html('cb-rank-body', rankRows(r));
    UI.html('cb-regime-body', regimeRows(r));
    UI.text('out-cb-note', noteTextOf(r));
    listWarnings('cb-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r) { lastSummary = ''; lastCard = null; return; }
    var cond = r.birthLabel + ' 출생 · ' + r.rankLabel + ' · ' + (r.care === 'center' ? (r.careFrom + '개월부터 어린이집·유치원') : '가정 양육') +
      ' · ' + r.regionLabel + (r.voucher ? ' · 상품권 +1만' : '') + ' · ' + r.regimeLabel;
    lastSummary =
      '[세후지갑 출산·육아 지원금 타임라인]\n' +
      '조건: ' + cond + '\n' +
      '· ' + r.welcomeLabel + ': ' + wonText(r.totalWelcome) + '\n' +
      '· 부모급여: ' + wonText(r.totalParent) + '\n' +
      '· ' + r.basicLabel + ': ' + wonText(r.totalBasic) + ' (0~155개월, ' + UI.won(r.basicMonths) + '개월)\n' +
      (r.totalBonus > 0 ? '· 가정보육 가산금: ' + wonText(r.totalBonus) + '\n' : '') +
      '· 가정양육수당: ' + wonText(r.totalCare) + ' (' + UI.won(r.careMonths) + '개월)\n' +
      '· 첫 해(0~11개월): ' + wonText(r.firstYear) + ' · 둘째 해(12~23개월): ' + wonText(r.secondYear) + '\n' +
      '· 2~6세(24~85개월): ' + wonText(r.midYears) + ' · 7~12세(86~155개월): ' + wonText(r.lateYears) + '\n' +
      '· 총 누적 수령액(중앙정부): ' + wonText(r.grandTotal) + '\n' +
      (r.local > 0 ? '· 지자체 출산축하금(직접 입력): ' + wonText(r.local) + ' → 포함 총액 ' + wonText(r.grandWithLocal) + '\n' : '') +
      '· ' + (r.reform ? '2027 개편안 기준(2026-12-02 예산 통과·아동수당법 개정안 본회의 의결 대기)' : '2026-12-31 기준 현행 제도') + ' · 참고용 추정치';
    lastCard = {
      title: '출산·육아 지원금 타임라인',
      subtitle: cond,
      headline: { label: '총 누적 수령액 (0~155개월)', value: wonText(r.grandTotal), sub: heroSubOf(r) },
      rows: [
        { label: r.welcomeLabel, value: wonText(r.totalWelcome) },
        { label: '부모급여', value: wonText(r.totalParent) },
        { label: r.basicLabel, value: wonText(r.totalBasic) },
        { label: '가정보육 가산금', value: wonText(r.totalBonus) },
        { label: '가정양육수당', value: wonText(r.totalCare) },
        { label: '첫 해 / 둘째 해', value: wonText(r.firstYear) + ' / ' + wonText(r.secondYear) }
      ],
      notes: [
        r.reform ? '2027 개편안: 2027년 예산 통과(2026-12-02) · 아동수당법 개정안(2224172) 본회의 의결 대기(2026-12-31 18시 기준)' : '현행 제도: 2026-12-31 기준 확정(아동수당은 13세 미만까지 단계적 확대)',
        r.asOf + ' 기준 · 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(p) {
    if ($('cb-rank')) $('cb-rank').value = p.rank;
    if ($('cb-year')) $('cb-year').value = String(p.year);
    if ($('cb-month')) $('cb-month').value = String(p.month);
    if ($('cb-care')) $('cb-care').value = p.care;
    if ($('cb-carefrom')) $('cb-carefrom').value = String(p.careFrom);
    if ($('cb-region')) $('cb-region').value = p.region;
    if ($('cb-voucher')) $('cb-voucher').checked = false;
    if ($('cb-local')) $('cb-local').value = '0';
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('cb-form');
    if (!form) return;

    var numIds = ['cb-carefrom', 'cb-local'];
    for (var i = 0; i < numIds.length; i++) {
      if ($(numIds[i])) UI.bindNumberInput($(numIds[i]), render);
    }
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    var presets = Calc.CHILD_BENEFIT.presets;
    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (!btn) return;
      btn.addEventListener('click', function () {
        for (var j = 0; j < presets.length; j++) { if (presets[j].key === pair[1]) applyPreset(presets[j]); }
      });
    });

    if ($('cb-care') && $('cb-care').addEventListener) {
      $('cb-care').addEventListener('change', function () {
        if (validCare(strVal('cb-care')) === 'center') {
          if ($('cb-carefrom-wrap')) $('cb-carefrom-wrap').hidden = false;
        }
      });
    }

    if (SHARE) {
      SHARE.init({
        page: 'child-benefit.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-child-benefit-' + SHARE.stamp() + '.png'; },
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
