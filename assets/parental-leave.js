/* =========================================================
   육아휴직 급여 · 6+6 부모육아휴직제 · 부모급여 (parental-leave.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.parentalLeaveCalc 하나로만 합니다.
   통상임금·기간·6+6 적용 여부로 일반 육아휴직 급여와
   6+6 부모육아휴직제 월별 수령액, 소득 대체율, 부모급여를
   합산한 가구 현금흐름을 계산합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function setMoney(id, v) { if ($(id)) $(id).value = UI.won(v); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readInput() {
    return {
      wage: val('ps-wage'),
      months: val('ps-months'),
      use66: isChecked('ps-use66'),
      spouseMonths: val('ps-spouse'),
      order: selected('ps-order') || 'first',
      net: val('ps-net'),
      benefit: selected('ps-benefit') || 'none'
    };
  }

  /* ---------- 공유 링크 ---------- */
  var MONEY = [['wage', 'ps-wage'], ['net', 'ps-net']];

  function contextParams() {
    return {
      wage: val('ps-wage'),
      months: val('ps-months'),
      use66: isChecked('ps-use66') ? '1' : '0',
      spouse: val('ps-spouse'),
      order: selected('ps-order') || 'first',
      net: val('ps-net'),
      benefit: selected('ps-benefit') || 'none'
    };
  }

  function applyParams(q) {
    var applied = false;
    for (var i = 0; i < MONEY.length; i++) {
      var key = MONEY[i][0], id = MONEY[i][1];
      if (q[key] == null || q[key] === '' || !$(id)) continue;
      var v = UI.parse(q[key]);
      if (v < 0) continue;
      setMoney(id, v);
      applied = true;
    }
    if (q.months != null && q.months !== '' && $('ps-months')) {
      var m = Math.round(UI.parse(q.months));
      if (m >= 1) { $('ps-months').value = String(m); applied = true; }
    }
    if (q.spouse != null && q.spouse !== '' && $('ps-spouse')) {
      var s = Math.round(UI.parse(q.spouse));
      if (s >= 0) { $('ps-spouse').value = String(s); applied = true; }
    }
    if (q.use66 === '1' || q.use66 === '0') {
      if ($('ps-use66')) $('ps-use66').checked = q.use66 === '1';
      applied = true;
    }
    if (q.order === 'first' || q.order === 'second') {
      if ($('ps-order')) $('ps-order').value = q.order;
      applied = true;
    }
    if (q.benefit === 'none' || q.benefit === 'age0' || q.benefit === 'age1') {
      if ($('ps-benefit')) $('ps-benefit').value = q.benefit;
      applied = true;
    }
    syncPanels();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.wage = String(last.wage);
      out.annualWage = String(last.wage * 12);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 1 : d); }
  function signedWon(n) {
    if (n > 0) return '+ ' + UI.won(n) + '원';
    if (n < 0) return '− ' + UI.won(Math.abs(n)) + '원';
    return '0원';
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

  function setBadge(r) {
    var el = $('out-ps-badge');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) el.classList.add(r.sixSixActive ? 'badge--safe' : 'badge--warn');
    }
    el.textContent = (r && r.valid) ? r.verdict : '—';
  }

  function syncPanels() {
    var on = isChecked('ps-use66');
    if ($('ps-66-panel')) $('ps-66-panel').hidden = !on;
  }

  function heroLabel(r) {
    if (!r || !r.valid) return '총 육아휴직 급여';
    return r.selectedIs66 ? '6+6 적용 시 총 육아휴직 급여' : '총 육아휴직 급여';
  }

  function heroValue(r) {
    if (!r || !r.valid) return '—';
    return wonText(r.selectedTotal);
  }

  function heroSub(r) {
    if (!r || !r.valid) return '월 통상임금과 육아휴직 기간을 입력하면 계산합니다.';
    var s = r.months + '개월 · 월 평균 ' + wonText(r.avgMonthly);
    if (r.sixSixActive) {
      s += ' · 일반 육아휴직 대비 ' + signedWon(r.sixSixDiff);
    } else if (r.use66) {
      s += ' · 6+6 미적용(배우자 사용 개월 없음)';
    }
    if (r.benefitMonthly > 0) s += ' · 부모급여 포함 가구 총액 ' + wonText(r.householdTotal);
    return s;
  }

  function replacementText(r) {
    if (!r || !r.valid) return '—';
    return pctText(r.replacementPct, 1);
  }

  /* ---------- 월별 표 ---------- */
  function monthlyRows(r) {
    var rows = [];
    for (var i = 0; i < r.schedule.length; i++) {
      var row = r.schedule[i];
      var diff = row.sixSix.amount - row.general.amount;
      var sixSixLabel = row.sixSix.applied
        ? wonText(row.sixSix.amount)
        : wonText(row.sixSix.amount) + ' <span style="color:var(--muted);font-size:.78rem">(일반 기준)</span>';
      rows.push(
        '<tr' + (r.selectedIs66 && row.sixSix.applied ? ' class="is-highlight"' : '') + '>' +
        '<td>' + row.month + '개월</td>' +
        '<td>' + UI.escape(wonText(row.general.amount)) + '</td>' +
        '<td>' + sixSixLabel + '</td>' +
        '<td>' + (diff === 0 ? '0원' : signedWon(diff)) + '</td>' +
        '<td>' + (row.benefit > 0 ? UI.escape(wonText(row.benefit)) : '—') + '</td>' +
        '<td>' + UI.escape(wonText(row.cashflow)) + '</td>' +
        '</tr>');
    }
    rows.push(
      '<tr class="is-highlight"><td>합계</td><td>' + UI.escape(wonText(r.generalTotal)) + '</td><td>' +
      UI.escape(wonText(r.sixSixTotal)) + '</td><td>' + UI.escape(signedWon(r.sixSixDiff)) + '</td><td>' +
      UI.escape(wonText(r.benefitTotal)) + '</td><td>' + UI.escape(wonText(r.householdTotal)) + '</td></tr>');
    return rows.join('');
  }

  function avgOf(total, months) { return months > 0 ? Math.round(total / months) : 0; }
  function peakOf(schedule, which) {
    var peak = 0, m = 1;
    for (var i = 0; i < schedule.length; i++) {
      var v = which === 'sixSix' ? schedule[i].sixSix.amount : schedule[i].general.amount;
      if (v > peak) { peak = v; m = schedule[i].month; }
    }
    return { peak: peak, month: m };
  }

  function compareRows(r) {
    var gAvg = avgOf(r.generalTotal, r.months);
    var sAvg = avgOf(r.sixSixTotal, r.months);
    var gPeak = peakOf(r.schedule, 'general');
    var sPeak = peakOf(r.schedule, 'sixSix');
    var gRep = r.net > 0 ? gAvg / r.net * 100 : 0;
    var sRep = r.net > 0 ? sAvg / r.net * 100 : 0;
    var rows = [
      ['1~6개월 합계', wonText(r.first6General), wonText(r.first6Six)],
      ['7개월 이후 합계', wonText(r.after7General), wonText(r.after7Six)],
      ['총 수령액 (' + r.months + '개월)', wonText(r.generalTotal), wonText(r.sixSixTotal)],
      ['월 평균 수령액', wonText(gAvg), wonText(sAvg)],
      ['최고 월 수령액', wonText(gPeak.peak) + ' (' + gPeak.month + '개월)', wonText(sPeak.peak) + ' (' + sPeak.month + '개월)'],
      [r.netProvided ? '기존 월 실수령 대비 평균 대체율' : '통상임금 대비 평균 대체율', pctText(gRep, 1), pctText(sRep, 1)],
      ['부모급여 포함 가구 총액', wonText(r.generalTotal + r.benefitTotal), wonText(r.sixSixTotal + r.benefitTotal)]
    ];
    return rows.map(function (row, idx) {
      var hl = idx === 2 ? ' class="is-highlight"' : '';
      return '<tr' + hl + '><td>' + UI.escape(row[0]) + '</td><td>' + UI.escape(row[1]) + '</td><td>' +
        UI.escape(row[2]) + '</td></tr>';
    }).join('');
  }

  function tipsHtml(r) {
    return r.tips.map(function (t) { return '<li>' + UI.escape(t) + '</li>'; }).join('');
  }

  function summaryText(r) {
    if (!r || !r.valid) return '월 통상임금을 입력하면 육아휴직 급여와 6+6 부모육아휴직제·부모급여 수령액을 계산합니다.';
    var s = '월 통상임금 ' + wonText(r.wage) + '으로 ' + r.months + '개월 육아휴직하면 ';
    if (r.selectedIs66) {
      s += '6+6 부모육아휴직제 적용 시 총 ' + wonText(r.selectedTotal) + '(월 평균 ' + wonText(r.avgMonthly) +
        ')을 받습니다. 일반 육아휴직제(총 ' + wonText(r.generalTotal) + ')보다 ' + signedWon(r.sixSixDiff) + ' 더 많습니다.';
    } else {
      s += '육아휴직 급여로 총 ' + wonText(r.selectedTotal) + '(월 평균 ' + wonText(r.avgMonthly) + ')을 받습니다.';
    }
    s += ' ' + (r.netProvided ? '기존 월 실수령액 ' + wonText(r.net) + ' 대비' : '통상임금 대비') +
      ' 평균 소득 대체율은 ' + pctText(r.replacementPct, 1) + '입니다.';
    if (r.benefitMonthly > 0) {
      s += ' 부모급여(' + r.benefitLabel + ' × ' + r.months + '개월 = ' + wonText(r.benefitTotal) + ')를 더하면 가구 총액은 ' +
        wonText(r.householdTotal) + ', 평균 월 현금흐름은 ' + wonText(r.avgCashflow) + '입니다.';
    }
    s += ' 사후지급금은 폐지되어 매월 전액 지급됩니다.';
    return s;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '통상임금 월 ' + wonText(r.wage) + ' · ' + r.months + '개월 · ' +
      (r.selectedIs66 ? '6+6 적용(공통 ' + r.commonMonths + '개월)' : (r.use66 ? '6+6 미적용' : '6+6 미적용')) +
      ' · 배우자 ' + r.spouseMonths + '개월 · 부모급여 ' + r.benefitLabel;
    lastSummary =
      '[세후지갑 육아휴직 급여 계산]\n' +
      '조건: ' + cond + '\n' +
      '· ' + r.verdict + ': 총 ' + wonText(r.selectedTotal) + ' (월 평균 ' + wonText(r.avgMonthly) + ')\n' +
      '· 일반 육아휴직 총액 ' + wonText(r.generalTotal) + ' · 6+6 총액 ' + wonText(r.sixSixTotal) + ' · 차이 ' + signedWon(r.sixSixDiff) + '\n' +
      '· ' + (r.netProvided ? '기존 월 실수령 대비' : '통상임금 대비') + ' 평균 소득 대체율 ' + pctText(r.replacementPct, 1) + '\n' +
      '· 부모급여 포함 가구 총액 ' + wonText(r.householdTotal) + ' · 사후지급금 0원(폐지)';

    lastCard = {
      title: '육아휴직 급여 · 6+6 · 부모급여',
      subtitle: cond,
      headline: {
        label: r.selectedIs66 ? '6+6 적용 시 총 육아휴직 급여' : '총 육아휴직 급여',
        value: wonText(r.selectedTotal),
        sub: '월 평균 ' + wonText(r.avgMonthly) + ' · 일반 대비 ' + signedWon(r.sixSixDiff)
      },
      rows: [
        { label: '총 육아휴직 급여', value: wonText(r.selectedTotal) },
        { label: '일반 육아휴직제 총액', value: wonText(r.generalTotal) },
        { label: '6+6 차이', value: signedWon(r.sixSixDiff) },
        { label: '월 평균 수령액', value: wonText(r.avgMonthly) },
        { label: '최고 월 수령액', value: wonText(r.peak) + ' (' + r.peakMonth + '개월)' },
        { label: '소득 대체율 (평균)', value: pctText(r.replacementPct, 1) },
        { label: '부모급여 합산', value: wonText(r.benefitTotal) },
        { label: '가구 총액 (부모급여 포함)', value: wonText(r.householdTotal) }
      ],
      notes: [
        '2026년 고용보험법 시행령 기준입니다. 일반 1~3개월 상한 250만·4~6개월 200만·7개월 이후 80% 160만 원, 6+6은 공통 사용 개월의 부모 각자 상한 250~450만 원, 월 하한 70만 원입니다.',
        '2025년 1월 1일 이후 사용분부터 사후지급금이 폐지되어 매월 전액 지급됩니다. 실제 수급액은 고용센터 산정으로 확인하세요.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    syncPanels();
    var input = readInput();
    var r = Calc.parentalLeaveCalc(input);
    last = r;

    if (!r.valid) {
      setBadge(r);
      UI.text('out-ps-hero-label', heroLabel(r));
      UI.text('out-ps-hero', heroValue(r));
      UI.text('out-ps-hero-sub', heroSub(r));
      ['out-ps-total', 'out-ps-general-total', 'out-ps-diff', 'out-ps-avg', 'out-ps-peak',
        'out-ps-replace', 'out-ps-benefit', 'out-ps-cashflow', 'out-ps-afterpay'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('ps-summary', summaryText(r));
      UI.html('ps-monthly-body', '');
      UI.html('ps-compare-body', '');
      UI.html('ps-tips', '');
      listWarnings('ps-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    setBadge(r);
    UI.text('out-ps-hero-label', heroLabel(r));
    UI.text('out-ps-hero', heroValue(r));
    UI.text('out-ps-hero-sub', heroSub(r));
    UI.text('out-ps-total', wonText(r.selectedTotal));
    UI.text('out-ps-general-total', wonText(r.generalTotal));
    UI.text('out-ps-diff', signedWon(r.sixSixDiff));
    UI.text('out-ps-avg', wonText(r.avgMonthly));
    UI.text('out-ps-peak', wonText(r.peak) + ' (' + r.peakMonth + '개월)');
    UI.text('out-ps-replace', replacementText(r));
    UI.text('out-ps-benefit', r.benefitMonthly > 0 ? wonText(r.benefitTotal) : '0원');
    UI.text('out-ps-cashflow', wonText(r.firstCashflow));
    UI.text('out-ps-afterpay', r.afterPay === 0 ? '0원 (폐지)' : wonText(r.afterPay));
    UI.text('ps-summary', summaryText(r));
    UI.html('ps-monthly-body', monthlyRows(r));
    UI.html('ps-compare-body', compareRows(r));
    UI.html('ps-tips', tipsHtml(r));
    listWarnings('ps-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('ps-form')) return;

    ['ps-wage', 'ps-net'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var form = $('ps-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'parental-leave.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-parental-leave-' + SHARE.stamp() + '.png'; },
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
