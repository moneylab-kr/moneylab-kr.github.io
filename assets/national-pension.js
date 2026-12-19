/* =========================================================
   국민연금 예상 수령액 & 조기·연기 손익분기 비교기 (national-pension.html)
   ---------------------------------------------------------
   2026년 기준(2025년 연금개혁 반영)
     · A값 3,193,511원 · 비례상수 1.29(소득대체율 43%)
     · 기본연금액(연) = 1.29 × (A + B) × 가입기간 지급률
       (10년 미만 0 / 10~20년 50%+1년 5% / 20년 초과 1년 5% 추가)
     · 조기노령연금: 최대 5년 앞당김, 1년 6%(월 0.5%) 감액 → 5년 30%
     · 연기연금: 최대 5년 연기, 1년 7.2%(월 0.6%) 가산 → 5년 36%
     · 정상 지급개시연령: 출생연도별 60~65세(1969년생 이후 65세)
   계산은 calc-core.js 에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : '0'; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readIncome() {
    var startRaw = Math.round(UI.parse(selected('np-start')));
    if (!isFinite(startRaw)) startRaw = 0;
    return {
      monthlyIncome: val('np-income'),
      insuredYears: val('np-years'),
      birthYear: val('np-birth'),
      startOffset: Math.max(-5, Math.min(5, startRaw))
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    var r = last;
    return {
      income: val('np-income'),
      years: val('np-years'),
      birth: val('np-birth'),
      start: r ? String(r.selectedOffset) : selected('np-start')
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.income != null && q.income !== '' && $('np-income')) {
      var inc = UI.parse(q.income);
      if (inc > 0) { $('np-income').value = UI.won(inc); applied = true; }
    }
    if (q.years != null && q.years !== '' && $('np-years')) {
      var yrs = UI.parse(q.years);
      if (yrs >= 0) { $('np-years').value = String(Math.min(60, Math.round(yrs * 10) / 10)); applied = true; }
    }
    if (q.birth != null && q.birth !== '' && $('np-birth')) {
      var by = Math.round(UI.parse(q.birth));
      if (by >= 1930 && by <= 2020) { $('np-birth').value = String(by); applied = true; }
    }
    if (q.start != null && q.start !== '' && $('np-start')) {
      var off = Math.round(UI.parse(q.start));
      if (off >= -5 && off <= 5) { $('np-start').value = String(off); applied = true; }
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid && last.monthlyIncome > 0) out.monthly = last.chosen ? last.chosen.monthly : 0;
    return out;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var ch = r.chosen;
    var timing = ch.offset === 0 ? '정상 ' + ch.startAge + '세 수령'
      : (ch.offset < 0 ? '조기 ' + (-ch.offset) + '년 (' + ch.startAge + '세) 수령'
        : '연기 ' + ch.offset + '년 (' + ch.startAge + '세) 수령');
    var cond = '월평균 소득 ' + wonText(r.baseIncome) + ' · 가입 ' + (Math.round(r.insuredYears * 10) / 10) + '년 · ' +
      r.birthYear + '년생(정상 ' + r.normalAge + '세) · ' + timing;
    var beText = ch.breakEvenAge == null ? '정상 기준' : ch.breakEvenAge + '세';
    lastSummary =
      '[머니랩 국민연금 예상 수령액 계산기]\n' +
      '조건: ' + cond + '\n' +
      '· ' + timing + ' 월 예상 연금액: ' + wonText(ch.monthly) + ' (정상 대비 ' + UI.pct(ch.adjustRatePct, 1) + ')\n' +
      '· 정상(' + r.normalAge + '세) 월 예상액: ' + wonText(r.monthlyNormal) + '\n' +
      '· 가입기간 지급률: ' + UI.pct(r.payoutRatePct, 1) + '\n' +
      '· 정상 대비 손익분기 나이: ' + beText + '\n' +
      '· 90세까지 누적 수령액: ' + wonText(ch.cum[90] || 0) + '\n' +
      '· 2026년 월 연금보험료(9.5%): ' + wonText(r.monthlyContribution);
    lastCard = {
      title: '국민연금 예상 수령액',
      subtitle: cond + ' · 2026년 기준',
      headline: {
        label: timing + ' 월 예상 연금액',
        value: wonText(ch.monthly),
        sub: '정상 ' + r.normalAge + '세 기준 ' + wonText(r.monthlyNormal) + '의 ' + UI.pct(ch.adjustRatePct, 1)
      },
      rows: [
        { label: '정상 수령 시 월액', value: wonText(r.monthlyNormal) },
        { label: '가입기간 지급률', value: UI.pct(r.payoutRatePct, 1) },
        { label: '정상 대비 손익분기 나이', value: beText },
        { label: '90세까지 누적 수령액', value: wonText(ch.cum[90] || 0) },
        { label: '2026년 월 연금보험료 (9.5%)', value: wonText(r.monthlyContribution) }
      ],
      notes: [
        '2026년 A값 3,193,511원·비례상수 1.29(소득대체율 43%) 적용 추정치입니다.',
        '2025년 이전 가입기간은 더 큰 비례상수가 적용되어 실제 연금액이 더 클 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 표시 도우미 ---------- */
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

  function timingLabel(o) {
    if (o.offset === 0) return '정상 ' + o.startAge + '세';
    return (o.offset < 0 ? '조기' + (-o.offset) + '년 ' + o.startAge + '세' : '연기' + o.offset + '년 ' + o.startAge + '세');
  }

  /* ---------- 누적 수령액 SVG 라인 차트 ---------- */
  function niceMax(v) {
    if (v <= 0) return 100;
    var exp = Math.floor(Math.log(v) / Math.LN10);
    var base = Math.pow(10, exp);
    var f = v / base;
    var nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * base;
  }

  function renderChart(r) {
    var el = $('np-chart');
    if (!el) return;
    var opts = r.options || [];
    var early = opts[0];
    var normal = opts[5];
    var defer = opts[10];
    if (!early || !normal || !defer) { UI.html('np-chart', ''); return; }

    var startAge = normal.startAge - 5;
    var endAge = 100;
    if (endAge <= startAge) endAge = startAge + 40;
    var W = 760, H = 330;
    var pad = { top: 20, right: 18, bottom: 40, left: 78 };
    var plotW = W - pad.left - pad.right;
    var plotH = H - pad.top - pad.bottom;

    function cumAt(o, age) {
      return age > o.startAge ? o.monthly * 12 * (age - o.startAge) : 0;
    }
    var series = [
      { key: 'early', label: '5년 조기 (' + early.startAge + '세)', color: '#f0a020', o: early },
      { key: 'normal', label: '정상 (' + normal.startAge + '세)', color: '#0d9488', o: normal },
      { key: 'defer', label: '5년 연기 (' + defer.startAge + '세)', color: '#2563eb', o: defer }
    ];
    var maxV = 0;
    for (var s = 0; s < series.length; s++) {
      for (var a = startAge; a <= endAge; a++) {
        var v = cumAt(series[s].o, a);
        if (v > maxV) maxV = v;
      }
    }
    var yMax = niceMax(maxV || 1);
    var xOf = function (age) { return pad.left + (age - startAge) / (endAge - startAge) * plotW; };
    var yOf = function (v) { return pad.top + plotH - (v / yMax) * plotH; };

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="수령 시기별 나이별 누적 연금 수령액 비교 차트" preserveAspectRatio="xMidYMid meet">');
    for (var g = 0; g <= 4; g++) {
      var gv = yMax * (4 - g) / 4;
      var gy = pad.top + plotH * g / 4;
      svg.push('<line x1="' + pad.left + '" y1="' + gy.toFixed(1) + '" x2="' + (W - pad.right) + '" y2="' + gy.toFixed(1) + '" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"' + (g === 4 ? '' : ' stroke-dasharray="3 4"') + '/>');
      svg.push('<text x="' + (pad.left - 10) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.62">' + UI.escape(UI.shortWon(gv, false)) + '</text>');
    }
    var step = endAge - startAge > 40 ? 10 : 5;
    for (var age = startAge; age <= endAge; age++) {
      if ((age - startAge) % step === 0 || age === endAge) {
        var x = xOf(age);
        svg.push('<line x1="' + x.toFixed(1) + '" y1="' + (pad.top + plotH) + '" x2="' + x.toFixed(1) + '" y2="' + (pad.top + plotH + 5) + '" stroke="currentColor" stroke-opacity="0.5" stroke-width="1"/>');
        svg.push('<text x="' + x.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.62">' + age + '세</text>');
      }
    }
    for (var k = 0; k < series.length; k++) {
      var so = series[k];
      var pts = [];
      for (var a2 = startAge; a2 <= endAge; a2++) {
        pts.push(xOf(a2).toFixed(1) + ',' + yOf(cumAt(so.o, a2)).toFixed(1));
      }
      svg.push('<polyline fill="none" stroke="' + so.color + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="' + pts.join(' ') + '"><title>' + UI.escape(so.label) + '</title></polyline>');
      var endVal = cumAt(so.o, endAge);
      svg.push('<circle cx="' + xOf(endAge).toFixed(1) + '" cy="' + yOf(endVal).toFixed(1) + '" r="3.4" fill="' + so.color + '"/>');
    }
    svg.push('</svg>');
    UI.html('np-chart', svg.join(''));
  }

  /* ---------- 렌더 ---------- */
  function render() {
    var r = Calc.nationalPensionCalc(readIncome());
    last = r;

    var ch = r.chosen;
    UI.text('out-np-monthly', wonText(ch.monthly));
    UI.text('out-np-normal', wonText(r.monthlyNormal));
    UI.text('out-np-factor', UI.pct(r.payoutRatePct, 1) + ' (' + (Math.round(r.insuredYears * 10) / 10) + '년)');
    UI.text('out-np-base', wonText(r.baseIncome));
    UI.text('out-np-premium', wonText(r.monthlyContribution));
    UI.text('np-start-hint',
      r.ageBandLabel + ' → 정상 ' + r.normalAge + '세 수령 · 조기 최대 ' + r.earlyAge + '세(5년 앞당김) ~ 연기 최대 ' + (r.normalAge + 5) + '세(5년 미룸)');
    UI.text('np-table-caption',
      '수령 시작 나이에 따른 국민연금 월 수령액과 누적 수령액 (' + r.ageBandLabel + ' 정상 ' + r.normalAge + '세 · 가입 ' +
      (Math.round(r.insuredYears * 10) / 10) + '년 · 월평균 소득 ' + wonText(r.baseIncome) + ' 기준)');

    if (!r.valid) {
      UI.text('out-np-badge', '—');
      UI.text('out-np-monthly-sub', '월평균 소득을 입력하면 예상 연금액이 계산됩니다.');
      UI.text('np-note', '월평균 소득과 가입 기간을 입력하면 2026년 기준 예상 국민연금 월액과 조기·연기 손익분기 나이를 계산합니다.');
      UI.text('np-break-summary', '월평균 소득을 입력하면 수령 시기별 손익분기 나이가 여기에 표시됩니다.');
      UI.html('np-table-body', '');
      UI.html('np-breakdown-body', '');
      UI.html('np-chart', '');
      listWarnings('np-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    var badge = ch.offset === 0 ? '정상 수령 · 기준'
      : (ch.offset < 0 ? '조기 ' + (-ch.offset) + '년 · ' + UI.pct(ch.adjustRatePct, 1) + ' (감액)'
        : '연기 ' + ch.offset + '년 · ' + UI.pct(ch.adjustRatePct, 1) + ' (증액)');
    UI.text('out-np-badge', badge);
    UI.text('out-np-monthly-sub',
      ch.startAge + '세부터 평생 매월 · 정상(' + r.normalAge + '세) 대비 ' + UI.pct(ch.adjustRatePct, 1) +
      (r.insuredMonths < 120 ? ' · 가입 10년 미만' : ''));

    var note;
    if (r.insuredMonths < 120) {
      note = '가입기간이 10년(120개월)이 안 되면 노령연금 대신 그동안 낸 보험료와 이자를 돌려받는 반환일시금 대상입니다. ' +
        '2026년 기준 가입기간 지급률은 10년 50%에서 1년마다 5%씩 늘어 20년 100%, 이후 20년 초과 1년마다 5%가 더해집니다.';
    } else {
      note = '2026년 A값 ' + UI.won(r.aValue) + '원과 내 기준소득월액 ' + wonText(r.baseIncome) + '원을 더한 뒤 비례상수 ' +
        r.coefficient + '(소득대체율 43%)와 가입기간 지급률 ' + UI.pct(r.payoutRatePct, 1) + '을 곱해 연 ' + wonText(r.annualBasic) +
        ', 월 ' + wonText(r.monthlyNormal) + '원의 기본연금액을 계산했습니다. ' + (r.birthYear + '년생은 정상 지급개시연령 ' + r.normalAge + '세') +
        '이며, 여기에 수령 시기 조정률을 적용했습니다.';
    }
    UI.text('np-note', note);

    /* 손익분기 요약 */
    var early5 = r.options[0];
    var defer5 = r.options[10];
    var parts = [];
    if (early5 && early5.breakEvenAge != null) {
      parts.push('5년 앞당긴 조기수령(' + early5.startAge + '세)은 정상 수령(' + r.normalAge + '세)과 누적액이 ' +
        early5.breakEvenAge + '세에 같아지고, 그 전에는 조기수령이, 그 이후에는 정상 수령이 더 많습니다.');
    }
    if (defer5 && defer5.breakEvenAge != null) {
      parts.push('5년 늦춘 연기수령(' + defer5.startAge + '세)은 ' + defer5.breakEvenAge + '세에 누적액이 같아지고, 그 이후에는 연기수령이 더 많습니다.');
    }
    parts.push('90세까지 누적액은 조기 5년 ' + UI.shortWon(early5.cum[90]) + ' · 정상 ' + UI.shortWon(r.options[5].cum[90]) +
      ' · 연기 5년 ' + UI.shortWon(defer5.cum[90]) + '입니다.');
    UI.text('np-break-summary', parts.join(' '));

    /* 비교표 — 누적 수령액은 80·90·100세 세 시점만 (좁은 화면에서도 한눈에) */
    var cumAges = [80, 90, 100];
    var rowsHtml = r.options.map(function (o) {
      var on = o.offset === r.selectedOffset;
      var cls = on ? ' class="is-highlight"' : '';
      var be = o.breakEvenAge == null ? '—' : o.breakEvenAge + '세';
      var cells = cumAges.map(function (a) { return '<td title="' + UI.won(o.cum[a]) + '원">' + UI.shortWon(o.cum[a], false) + '</td>'; }).join('');
      return '<tr' + cls + '><td><span style="white-space:nowrap">' + UI.escape(timingLabel(o)) + '</span></td><td>' + UI.pct(o.adjustRatePct, 1) + '</td>' +
        '<td>' + wonText(o.monthly) + '</td><td>' + be + '</td>' + cells + '</tr>';
    });
    UI.html('np-table-body', rowsHtml.join(''));

    /* 계산 내역 */
    var rows = [
      row('가입기간', (Math.round(r.insuredYears * 10) / 10) + '년 (' + r.insuredMonths + '개월)'),
      row('2026년 A값 (전체 가입자 평균소득월액)', wonText(r.aValue)),
      row('기준소득월액 (B, 하한 41만~상한 659만)', wonText(r.baseIncome)),
      row('A + B', wonText(r.aValue + r.baseIncome)),
      row('비례상수 (2026년, 소득대체율 43%)', String(r.coefficient)),
      row('가입기간 지급률', UI.pct(r.payoutRatePct, 1)),
      row('기본연금액 (연)', wonText(r.annualBasic)),
      row('정상 수령 시 월 연금액 (' + r.normalAge + '세)', wonText(r.monthlyNormal), { bold: true }),
      row('선택한 수령 시기', timingLabel(ch) + ' · 조정률 ' + UI.pct(ch.adjustRatePct, 1)),
      row(timingLabel(ch) + ' 월 예상 연금액', wonText(ch.monthly), { accent: true }),
      row('2026년 월 연금보험료 (9.5%)', wonText(r.monthlyContribution) + ' · 사업장 본인 부담 4.75% ' + wonText(r.employeeContribution))
    ];
    UI.html('np-breakdown-body', rows.join(''));

    renderChart(r);
    listWarnings('np-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('np-form')) return;

    ['np-income', 'np-years', 'np-birth'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var form = $('np-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    var sel = $('np-start');
    if (sel) sel.addEventListener('change', render);

    if (SHARE) {
      SHARE.init({
        page: 'national-pension.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-national-pension-' + SHARE.stamp() + '.png'; },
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
