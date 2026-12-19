/* =========================================================
   근로장려금·자녀장려금 모의계산기 (eitc.html)
   ---------------------------------------------------------
   2026년 신청(2025년 귀속) 기준 — 조세특례제한법 제100조의3~제100조의7,
   제100조의28~제100조의31
     · 근로장려금: 단독 2,200만·홑벌이 3,200만·맞벌이 4,400만 원 미만
       점증(단독 400만·홑벌이 700만·맞벌이 800만까지) → 평탄(최대 165·285·330만)
       → 점감(평탄 상한 ~ 기준금액)
     · 자녀장려금: 부양자녀(18세 미만)·총소득 7,000만 원 미만, 1인당 100만~50만 원
     · 재산: 2.4억 원 미만(1.7억~2.4억은 50% 감액), 기한 후 신청 95%
     · 최소 지급(제100조의7③): 1.5만 원 미만 0원 · 점증 1.5만~10만 → 10만 ·
       점감 1.5만~3만 → 3만
   계산은 calc-core.js 에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var SEG_LABEL = { ramp: '점증구간', flat: '평탄구간', taper: '점감구간', none: '해당 없음' };
  var SEG_SHORT = { ramp: '점증', flat: '평탄', taper: '점감', none: '—' };

  /* ---------- 입력 읽기 ---------- */
  function readInput() {
    return {
      household: selected('eitc-household') || 'singleEarner',
      income: val('eitc-income'),
      otherIncome: val('eitc-other'),
      children: val('eitc-children'),
      property: val('eitc-property'),
      late: isChecked('eitc-late')
    };
  }

  function contextParams() {
    return {
      household: last ? last.household : (selected('eitc-household') || 'singleEarner'),
      income: val('eitc-income'),
      other: val('eitc-other'),
      children: last ? last.children : Math.round(val('eitc-children')),
      property: val('eitc-property'),
      late: isChecked('eitc-late') ? '1' : '0'
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.household != null && q.household !== '' && $('eitc-household')) {
      var hk = String(q.household);
      var okH = false;
      for (var i = 0; i < Calc.EITC.households.length; i++) {
        if (Calc.EITC.households[i].key === hk) okH = true;
      }
      if (okH) { $('eitc-household').value = hk; applied = true; }
    }
    if (q.income != null && q.income !== '' && $('eitc-income')) {
      var inc = UI.parse(q.income);
      if (inc > 0) { $('eitc-income').value = UI.won(inc); applied = true; }
    }
    if (q.other != null && q.other !== '' && $('eitc-other')) {
      var oth = UI.parse(q.other);
      if (oth >= 0) { $('eitc-other').value = UI.won(oth); applied = true; }
    }
    if (q.children != null && q.children !== '' && $('eitc-children')) {
      var ch = Math.max(0, Math.min(10, Math.round(UI.parse(q.children))));
      $('eitc-children').value = String(ch);
      applied = true;
    }
    if (q.property != null && q.property !== '' && $('eitc-property')) {
      var pr = UI.parse(q.property);
      if (pr >= 0) { $('eitc-property').value = UI.won(pr); applied = true; }
    }
    if (q.late != null && q.late !== '' && $('eitc-late')) {
      var l = String(q.late);
      $('eitc-late').checked = !(l === '0' || l === 'no' || l === 'false');
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) out.children = last.children;
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function short(n) { return UI.shortWon(n, false); }

  function row(label, value, opts) {
    opts = opts || {};
    var cls = opts.accent ? ' style="font-weight:750;color:var(--accent-dark)"'
      : (opts.bold ? ' style="font-weight:750"' : '');
    return '<tr><td>' + UI.escape(label) + '</td><td' + cls + '>' + UI.escape(value) + '</td></tr>';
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

  function segmentRange(r) {
    if (r.segment === 'ramp') return '점증구간 (0 ~ ' + short(r.rampEnd) + '원)';
    if (r.segment === 'flat') return '평탄구간 (' + short(r.rampEnd) + ' ~ ' + short(r.flatEnd) + '원)';
    if (r.segment === 'taper') return '점감구간 (' + short(r.flatEnd) + ' ~ ' + short(r.incomeLimit) + '원)';
    return '해당 없음';
  }

  function propertyLabel(r) {
    if (r.propertyOverLimit) return '자격 미달 (2.4억 원 이상)';
    if (r.propertyReduced) return '50% 감액 (1.7억~2.4억)';
    return '감액 없음 (1.7억 미만)';
  }

  /* ---------- 근로장려금 곡선 차트 ---------- */
  function niceMax(v) {
    if (v <= 0) return 100;
    var exp = Math.floor(Math.log(v) / Math.LN10);
    var base = Math.pow(10, exp);
    var f = v / base;
    var nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * base;
  }

  function renderChart(r) {
    var el = $('eitc-chart');
    if (!el) return;
    if (r.propertyOverLimit) {
      UI.html('eitc-chart', '<p class="result-note" style="margin:0">가구원 재산 합계액이 2억 4천만 원 이상이면 근로·자녀장려금 대상이 아니라 그래프를 표시하지 않습니다.</p>');
      return;
    }
    var curve = r.curve || [];
    if (!curve.length || r.incomeLimit <= 0) { UI.html('eitc-chart', ''); return; }

    var W = 760, H = 330;
    var pad = { top: 22, right: 18, bottom: 40, left: 78 };
    var plotW = W - pad.left - pad.right;
    var plotH = H - pad.top - pad.bottom;
    var yMax = niceMax(r.maxEitc || 1);
    var xMax = r.incomeLimit;

    function xOf(income) { return pad.left + Math.max(0, Math.min(1, income / xMax)) * plotW; }
    function yOf(v) { return pad.top + plotH - Math.max(0, v) / yMax * plotH; }

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="총급여액 등에 따른 근로장려금 예상액 곡선 (점증·평탄·점감)" preserveAspectRatio="xMidYMid meet">');

    /* 가로 격자 + y축 */
    for (var g = 0; g <= 4; g++) {
      var gv = yMax * (4 - g) / 4;
      var gy = pad.top + plotH * g / 4;
      svg.push('<line x1="' + pad.left + '" y1="' + gy.toFixed(1) + '" x2="' + (W - pad.right) + '" y2="' + gy.toFixed(1) + '" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"' + (g === 4 ? '' : ' stroke-dasharray="3 4"') + '/>');
      svg.push('<text x="' + (pad.left - 10) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.62">' + UI.escape(short(gv)) + '</text>');
    }

    /* x축 눈금 (500만 원 간격) */
    var stepX = 5000000;
    if (xMax <= 24000000) stepX = 5000000;
    var ticks = Math.floor(xMax / stepX);
    for (var t = 0; t <= ticks; t++) {
      var tv = t * stepX;
      var tx = xOf(tv);
      svg.push('<line x1="' + tx.toFixed(1) + '" y1="' + (pad.top + plotH) + '" x2="' + tx.toFixed(1) + '" y2="' + (pad.top + plotH + 5) + '" stroke="currentColor" stroke-opacity="0.5" stroke-width="1"/>');
      svg.push('<text x="' + tx.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.62">' + UI.escape(short(tv)) + '</text>');
    }
    if (xMax % stepX !== 0) {
      svg.push('<text x="' + xOf(xMax).toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.62">' + UI.escape(short(xMax)) + '</text>');
    }

    /* 구간 경계선과 이름 */
    var bounds = [r.rampEnd, r.flatEnd];
    for (var b = 0; b < bounds.length; b++) {
      var bx = xOf(bounds[b]);
      svg.push('<line x1="' + bx.toFixed(1) + '" y1="' + pad.top + '" x2="' + bx.toFixed(1) + '" y2="' + (pad.top + plotH) + '" stroke="currentColor" stroke-opacity="0.32" stroke-width="1" stroke-dasharray="4 4"/>');
    }
    var segCenters = [
      { label: '점증', x: xOf(r.rampEnd / 2), w: r.rampEnd },
      { label: '평탄', x: xOf((r.rampEnd + r.flatEnd) / 2), w: r.flatEnd - r.rampEnd },
      { label: '점감', x: xOf((r.flatEnd + r.incomeLimit) / 2), w: r.incomeLimit - r.flatEnd }
    ];
    for (var sc = 0; sc < segCenters.length; sc++) {
      var segX = Math.max(pad.left + 16, Math.min(W - pad.right - 16, segCenters[sc].x));
      svg.push('<text x="' + segX.toFixed(1) + '" y="' + (H - 26) + '" text-anchor="middle" font-size="10.5" fill="currentColor" fill-opacity="0.55">' + segCenters[sc].label + '</text>');
    }

    /* 곡선 */
    var pts = [];
    for (var i = 0; i < curve.length; i++) {
      pts.push(xOf(curve[i].income).toFixed(1) + ',' + yOf(curve[i].amount).toFixed(1));
    }
    svg.push('<polyline fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="' + pts.join(' ') + '"><title>근로장려금 예상액 곡선</title></polyline>');

    /* 현재 소득 표식 */
    if (r.valid && r.income < r.incomeLimit) {
      var curX = xOf(r.income);
      var curY = yOf(r.eitc.final);
      svg.push('<line x1="' + curX.toFixed(1) + '" y1="' + pad.top + '" x2="' + curX.toFixed(1) + '" y2="' + (pad.top + plotH) + '" stroke="#e0a020" stroke-width="1.6" stroke-dasharray="2 3"/>');
      svg.push('<circle cx="' + curX.toFixed(1) + '" cy="' + curY.toFixed(1) + '" r="4.6" fill="#e0a020" stroke="#ffffff" stroke-width="1.5"><title>현재 총급여액 등 ' + UI.escape(wonText(r.income)) + ' · 근로장려금 ' + UI.escape(wonText(r.eitc.final)) + '</title></circle>');
      var labelText = '현재 ' + short(r.income);
      var lx = Math.max(pad.left + 4, Math.min(W - pad.right - 4, curX));
      var anchor = curX > W * 0.62 ? 'end' : (curX < W * 0.38 ? 'start' : 'middle');
      svg.push('<text x="' + lx.toFixed(1) + '" y="' + (pad.top + 13).toFixed(1) + '" text-anchor="' + anchor + '" font-size="11" font-weight="700" fill="currentColor" stroke="#ffffff" stroke-width="3" paint-order="stroke" stroke-linejoin="round">' + UI.escape(labelText) + '</text>');
    }

    svg.push('</svg>');
    UI.html('eitc-chart', svg.join(''));
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.householdLabel + ' · 총급여액 등 ' + wonText(r.income) +
      (r.otherIncome > 0 ? ' + 기타소득 ' + wonText(r.otherIncome) : '') +
      ' · 부양자녀 ' + r.children + '명 · 재산 ' + wonText(r.property) +
      (r.late ? ' · 기한 후 신청(95%)' : '');
    lastSummary =
      '[머니랩 근로·자녀장려금 모의계산기]\n' +
      '조건: ' + cond + ' (2026년 신청 · 2025년 귀속 기준)\n' +
      '· 예상 지급액 합계: ' + wonText(r.total) + '\n' +
      '· 근로장려금: ' + wonText(r.eitc.final) + ' (' + r.segmentLabel + (r.eitc.eligible ? '' : ' · 해당 없음') + ')\n' +
      '· 자녀장려금: ' + wonText(r.ctc.final) + (r.children > 0 && r.ctc.eligible ? ' (자녀 1명당 ' + wonText(r.ctc.perChild) + ' × ' + r.children + '명)' : '') + '\n' +
      '· 총소득 기준금액: ' + wonText(r.incomeLimit) + ' 미만 (판정 총소득 ' + wonText(r.totalIncome) + ')\n' +
      '· 재산 감액: ' + propertyLabel(r) + (r.late ? ' · 기한 후 95%' : '');
    lastCard = {
      title: '근로·자녀장려금 모의계산',
      subtitle: cond + ' · 2026년 신청(2025년 귀속) 기준',
      headline: {
        label: '예상 지급액 (근로장려금 + 자녀장려금)',
        value: wonText(r.total),
        sub: '근로장려금 ' + wonText(r.eitc.final) + ' + 자녀장려금 ' + wonText(r.ctc.final)
      },
      rows: [
        { label: '근로장려금', value: wonText(r.eitc.final) },
        { label: '자녀장려금 (부양자녀 ' + r.children + '명)', value: wonText(r.ctc.final) },
        { label: '총소득 기준금액', value: wonText(r.incomeLimit) + ' 미만' },
        { label: '근로장려금 소득 구간', value: segmentRange(r) },
        { label: '재산 감액', value: propertyLabel(r) },
        { label: '기한 후 신청 감액', value: r.late ? '95% 적용' : '없음' }
      ],
      notes: [
        '2026년 신청(2025년 귀속) 기준 조세특례제한법 산정식으로 계산한 추정치입니다.',
        '실제 결정액은 시행령 별표 11·11의2 산정표(구간별 1,000원 단위)로 정해져 수천 원 차이가 날 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 렌더 ---------- */
  function render() {
    var r = Calc.eitcCalc(readInput());
    last = r;

    UI.text('eitc-limit-hint',
      r.householdLabel + ': 총소득 ' + wonText(r.incomeLimit) + ' 미만 · 최대 ' + wonText(r.maxEitc) +
      ' · 점증 ~' + short(r.rampEnd) + ' / 평탄 ' + short(r.rampEnd) + '~' + short(r.flatEnd) + ' / 점감 ' + short(r.flatEnd) + '~' + short(r.incomeLimit));

    UI.text('out-eitc-eitc', wonText(r.eitc.final));
    UI.text('out-eitc-ctc', wonText(r.ctc.final));
    UI.text('out-eitc-segment', segmentRange(r));
    UI.text('out-eitc-property', propertyLabel(r));

    if (!r.valid) {
      UI.text('out-eitc-total', '—');
      UI.text('out-eitc-badge', '—');
      UI.text('out-eitc-sub', '총급여액 등을 입력하면 예상 근로·자녀장려금이 계산됩니다.');
      UI.text('eitc-note', '총급여액 등(근로소득 총급여 + 사업소득×업종별 조정률 + 종교인소득)을 입력하면 2026년 신청 기준 예상 근로장려금·자녀장려금을 계산합니다.');
      UI.text('eitc-curve-summary', '총급여액 등을 입력하면 소득 구간별 근로장려금 곡선 위에 현재 위치가 표시됩니다.');
      UI.text('eitc-table-caption', '소득 구간별 예상 지급액 (총급여액 등 기준)');
      UI.html('eitc-breakdown-body', '');
      UI.html('eitc-table-body', '');
      UI.html('eitc-chart', '');
      listWarnings('eitc-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    /* 요약 */
    var badgeParts = [r.householdLabel];
    badgeParts.push(r.eitc.eligible ? r.segmentLabel : '근로장려금 해당 없음');
    if (r.late) badgeParts.push('기한 후 95%');
    if (r.propertyReduced) badgeParts.push('재산 50% 감액');
    UI.text('out-eitc-total', wonText(r.total));
    UI.text('out-eitc-badge', badgeParts.join(' · '));
    UI.text('out-eitc-sub',
      '근로장려금 ' + wonText(r.eitc.final) + ' + 자녀장려금 ' + wonText(r.ctc.final) +
      ' · 총소득 기준금액 ' + wonText(r.incomeLimit) + ' 미만 (판정 총소득 ' + wonText(r.totalIncome) + ')');

    var noteParts = [];
    noteParts.push(r.householdLabel + ' · 총급여액 등 ' + wonText(r.income) + '원은 ' + r.segmentLabel + '입니다.');
    if (r.eitc.eligible) {
      noteParts.push('근로장려금은 산정액 ' + wonText(r.eitc.raw) + '원' +
        (r.propertyReduced ? ' × 재산 감액 50%' : '') + (r.late ? ' × 기한 후 95%' : '') +
        ' → ' + wonText(r.eitc.final) + '원으로 계산했습니다.');
    } else {
      noteParts.push('근로장려금은 신청 요건을 충족하지 않아 0원입니다' +
        (r.propertyOverLimit ? '(재산 2억 4천만 원 이상)' : (r.eitc.incomeOk ? '' : '(총소득 기준금액 이상)')) + '.');
    }
    if (r.ctc.eligible) {
      noteParts.push('자녀장려금은 부양자녀 ' + r.children + '명 × 1명당 ' + wonText(r.ctc.perChild) + '원' +
        (r.propertyReduced ? ' × 50%' : '') + (r.late ? ' × 95%' : '') + ' = ' + wonText(r.ctc.final) + '원입니다.');
    } else if (r.household === 'single') {
      noteParts.push('자녀장려금은 홑벌이·맞벌이 가구에만 해당합니다(단독가구 없음).');
    } else if (r.children === 0) {
      noteParts.push('부양자녀가 없으면 자녀장려금은 0원입니다.');
    } else if (r.totalIncome >= r.ctc.incomeLimit) {
      noteParts.push('판정 총소득이 7,000만 원 이상이라 자녀장려금은 0원입니다.');
    } else {
      noteParts.push('자녀장려금은 0원입니다.');
    }
    noteParts.push('실제 결정액은 시행령 산정표(구간별 1,000원 단위)로 정해져 이 계산값과 수천 원 차이가 날 수 있습니다.');
    UI.text('eitc-note', noteParts.join(' '));

    /* 곡선 요약 */
    var maxAt = '';
    if (r.rampEnd < r.flatEnd) {
      maxAt = '근로장려금은 총급여액 등 ' + short(r.rampEnd) + '~' + short(r.flatEnd) + '원(평탄구간)에서 최대 ' +
        wonText(r.maxEitc) + '원입니다. 현재 총급여액 등 ' + wonText(r.income) + '원은 ' + r.segmentLabel + '이며, ' +
        wonText(r.incomeLimit) + ' 이상이면 근로장려금이 0원입니다.';
    }
    var childTxt = r.household === 'single'
      ? '자녀장려금은 홑벌이·맞벌이 가구만 해당합니다.'
      : '자녀장려금은 자녀 1명당 ' + short(r.ctc.flatEnd) + '원까지 ' + wonText(r.ctc.maxPerChild) +
        ', 7,000만 원 미만까지 줄어 최소 ' + wonText(r.ctc.minPerChild) + '입니다.';
    UI.text('eitc-curve-summary', maxAt + ' ' + childTxt);

    /* 계산 내역 */
    var e = r.eitc;
    var c = r.ctc;
    var rows = [
      row('가구 유형', r.householdLabel + ' (총소득 기준 ' + wonText(r.incomeLimit) + ' 미만)'),
      row('판정 총소득 (총급여액 등 + 이자·배당·연금·기타)', wonText(r.totalIncome) + (r.otherIncome > 0 ? ' (총급여액 등 ' + wonText(r.income) + ' + 기타 ' + wonText(r.otherIncome) + ')' : '')),
      row('총급여액 등 (지급액 산정 기준)', wonText(r.income)),
      row('근로장려금 소득 구간', segmentRange(r)),
      row('근로장려금 산정액 (산식)', wonText(e.raw)),
      row('재산 감액 (2.4억 미만 · 1.7억 이상 50%)', r.propertyOverLimit ? '자격 미달' : (r.propertyReduced ? '× 50% → ' + wonText(e.afterProperty) : '없음 (100%)')),
      row('기한 후 신청 감액 (5%)', r.late ? '× 95% → ' + wonText(e.afterLate) : '없음 (100%)'),
      row('근로장려금 결정액 (최소 지급 규칙 반영)', wonText(e.final), { bold: true }),
      row('자녀장려금 1명당 금액', r.household === 'single' ? '해당 없음 (단독가구)' : (r.children > 0 ? wonText(c.perChild) + ' × ' + r.children + '명' : '부양자녀 없음')),
      row('자녀장려금 산정액', wonText(c.raw)),
      row('자녀장려금 결정액 (재산·기한 후 감액 반영)', wonText(c.final), { bold: true }),
      row('예상 지급액 합계 (근로장려금 + 자녀장려금)', wonText(r.total), { accent: true })
    ];
    UI.html('eitc-breakdown-body', rows.join(''));

    /* 소득별 비교표 */
    var samples = r.samples || [];
    var nearest = -1;
    var best = Infinity;
    for (var s = 0; s < samples.length; s++) {
      var d = Math.abs(samples[s].income - r.income);
      if (d < best) { best = d; nearest = s; }
    }
    var tableRows = samples.map(function (sm, idx) {
      var on = idx === nearest;
      return '<tr' + (on ? ' class="is-highlight"' : '') + '><td>' + wonText(sm.income) + '</td><td>' + SEG_SHORT[sm.segment] +
        '</td><td>' + wonText(sm.eitc) + '</td><td>' + wonText(sm.ctc) + '</td><td style="font-weight:750">' + wonText(sm.total) + '</td></tr>';
    }).join('');
    UI.html('eitc-table-body', tableRows);
    UI.text('eitc-table-caption',
      r.householdLabel + ' · 부양자녀 ' + r.children + '명 · 재산 ' + propertyLabel(r) + (r.late ? ' · 기한 후 95%' : '') +
      ' 기준 소득 구간별 예상 지급액 (총급여액 등 기준, 2025년 귀속·2026년 신청)');

    renderChart(r);
    listWarnings('eitc-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('eitc-form')) return;

    ['eitc-income', 'eitc-other', 'eitc-property'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var form = $('eitc-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['eitc-household', 'eitc-children', 'eitc-late'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'eitc.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-eitc-' + SHARE.stamp() + '.png'; },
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
