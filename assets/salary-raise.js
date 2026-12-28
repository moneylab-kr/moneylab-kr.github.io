/* =========================================================
   연봉 인상률·성과급 실수령액 + 이직 연봉 협상 계산기 (salary-raise.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.salaryRaiseCalc 하나로만 합니다.
   현재·변경 후 연봉을 연봉 실수령액 계산기(salaryNetPay)로 각각 계산해
   월·연 실수령 증가액, 실효 한계공제율, 성과급 원천징수·연말정산 기준 수령액을 보여줍니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastInput = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentMode() {
    if (isChecked('sr-mode-offer')) return 'offer';
    if (isChecked('sr-mode-bonus')) return 'bonus';
    return 'rate';
  }

  function readInput() {
    return {
      currentAnnual: val('sr-current'),
      mealIncluded: isChecked('sr-meal'),
      dependents: selected('sr-deps') || '1',
      mode: currentMode(),
      raisePct: val('sr-rate'),
      offerAnnual: val('sr-offer'),
      bonus: val('sr-bonus')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      current: String(val('sr-current')),
      meal: isChecked('sr-meal') ? '1' : '0',
      deps: selected('sr-deps') || '1',
      mode: currentMode(),
      rate: String(val('sr-rate')),
      offer: String(val('sr-offer')),
      bonus: String(val('sr-bonus'))
    };
  }

  function syncMode() {
    var mode = currentMode();
    if ($('sr-panel-rate')) $('sr-panel-rate').hidden = mode !== 'rate';
    if ($('sr-panel-offer')) $('sr-panel-offer').hidden = mode !== 'offer';
    if ($('sr-panel-bonus')) $('sr-panel-bonus').hidden = mode !== 'bonus';
  }

  function applyParams(q) {
    var applied = false;
    if (q.current != null && q.current !== '') {
      var cur = UI.parse(q.current);
      if (cur >= 0 && $('sr-current')) { $('sr-current').value = UI.won(cur); applied = true; }
    }
    if (q.meal === '1' || q.meal === '0' || q.meal === 'true' || q.meal === 'false') {
      if ($('sr-meal')) { $('sr-meal').checked = !(q.meal === '0' || q.meal === 'false'); applied = true; }
    }
    if (q.deps != null && q.deps !== '') {
      var d = Math.round(UI.parse(q.deps));
      if (d >= 1 && d <= 11 && $('sr-deps')) { $('sr-deps').value = String(d); applied = true; }
    }
    if (q.mode === 'rate' || q.mode === 'offer' || q.mode === 'bonus') {
      var map = { rate: 'sr-mode-rate', offer: 'sr-mode-offer', bonus: 'sr-mode-bonus' };
      var radio = $(map[q.mode]);
      if (radio) { radio.checked = true; applied = true; }
    }
    if (q.rate != null && q.rate !== '') {
      var rp = UI.parse(q.rate);
      if (rp >= -100 && rp <= 100 && $('sr-rate')) { $('sr-rate').value = String(rp); applied = true; }
    }
    if (q.offer != null && q.offer !== '') {
      var of = UI.parse(q.offer);
      if (of >= 0 && $('sr-offer')) { $('sr-offer').value = UI.won(of); applied = true; }
    }
    if (q.bonus != null && q.bonus !== '') {
      var bn = UI.parse(q.bonus);
      if (bn >= 0 && $('sr-bonus')) { $('sr-bonus').value = UI.won(bn); applied = true; }
    }
    syncMode();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.newAnnual = String(last.totalAnnualAfter);
      out.nontax = String(last.monthlyNonTaxable);
      out.dependents = String(last.dependents);
      out.newGross = String(last.after.tax.gross);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 1 : d); }
  function signedWon(n) {
    if (n > 0) return '+' + UI.won(n) + '원';
    if (n < 0) return '-' + UI.won(Math.abs(n)) + '원';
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

  function verdictOf(r) {
    if (r.mode === 'bonus') return r.direction === 'up' ? '성과급 추가' : '변동 없음';
    if (r.direction === 'up') return '연봉 인상';
    if (r.direction === 'down') return '연봉 인하';
    return '연봉 동결';
  }

  function setBadge(r) {
    var el = $('out-sr-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      el.classList.remove('badge--isa');
      if (r && r.valid) {
        if (r.direction === 'up') el.classList.add('badge--safe');
        else if (r.direction === 'down') el.classList.add('badge--over');
        else el.classList.add('badge--warn');
      }
    }
    el.textContent = (r && r.valid) ? verdictOf(r) : '—';
  }

  function compareHtml(r) {
    var b = r.before, a = r.after;
    var bonusMode = r.mode === 'bonus';
    var bTax = b.tax.monthlyIncomeTax + b.tax.monthlyLocalTax;
    var aTax = a.tax.monthlyIncomeTax + a.tax.monthlyLocalTax;
    var rows = [
      ['연봉 (세전)', wonText(r.currentAnnual), bonusMode ? wonText(r.currentAnnual) + ' + 성과급 ' + wonText(r.nominalIncrease) : wonText(r.newAnnual), signedWon(r.nominalIncrease)],
      ['월 급여 (세전)', wonText(b.monthlyGross), wonText(a.monthlyGross), signedWon(a.monthlyGross - b.monthlyGross)],
      ['4대 보험 (본인, 월)', wonText(b.insurance.total), wonText(a.insurance.total), signedWon(a.insurance.total - b.insurance.total)],
      ['소득세 + 지방소득세 (월)', wonText(bTax), wonText(aTax), signedWon(aTax - bTax)],
      ['월 실수령액', wonText(b.netMonthly), wonText(a.netMonthly), signedWon(a.netMonthly - b.netMonthly)],
      ['연 실수령액', wonText(b.netAnnual), wonText(a.netAnnual), signedWon(a.netAnnual - b.netAnnual)],
      ['공제율 (월 급여 대비)', pctText(b.deductionRatePct, 1), pctText(a.deductionRatePct, 1), '']
    ];
    return rows.map(function (row, i) {
      var hl = i === 4 || i === 5;
      return '<tr' + (hl ? ' class="is-highlight"' : '') + '><td>' + UI.escape(row[0]) + '</td><td>' + UI.escape(row[1]) +
        '</td><td>' + UI.escape(row[2]) + '</td><td>' + UI.escape(row[3]) + '</td></tr>';
    }).join('');
  }

  function increaseHtml(r) {
    var bonusMode = r.mode === 'bonus';
    var eff = r.effectiveDeductionRatePct === null ? '—' : pctText(r.effectiveDeductionRatePct, 1);
    var th = r.takeHomeRatePct === null ? '—' : pctText(r.takeHomeRatePct, 1);
    var rows = [
      [bonusMode ? '명목 성과급' : '명목 인상액 (' + pctText(r.nominalPct, 2) + ')', wonText(r.nominalIncrease)],
      ['4대 보험 증가 (연)', wonText(r.insuranceIncreaseAnnual)],
      ['소득세 + 지방소득세 증가 (연)', wonText(r.taxIncreaseAnnual)],
      ['세금·4대보험 차감 합계 (연)', wonText(r.deductionIncreaseAnnual)],
      [bonusMode ? '실수령 증가 (연·연말정산 기준)' : '실수령 증가 (연)', signedWon(r.netIncreaseAnnual)],
      ['실수령 증가 (월)', signedWon(r.netIncreaseMonthly)],
      ['실효 한계공제율', eff],
      ['손에 쥐는 비율', th]
    ];
    return rows.map(function (row, i) {
      var hl = i === 3 || i === 6 || i === 7;
      return '<tr' + (hl ? ' class="is-highlight"' : '') + '><td>' + UI.escape(row[0]) + '</td><td><strong>' + UI.escape(row[1]) + '</strong></td></tr>';
    }).join('');
  }

  function scenarioHtml(input, r) {
    var rates = [3, 5, 7, 10, 15];
    var curRate = r.mode === 'rate' ? Math.round(r.raisePct * 100) / 100 : null;
    return rates.map(function (p) {
      var s = Calc.salaryRaiseCalc({
        currentAnnual: input.currentAnnual,
        mealIncluded: input.mealIncluded,
        dependents: input.dependents,
        mode: 'rate',
        raisePct: p
      });
      var eff = s.effectiveDeductionRatePct === null ? '—' : pctText(s.effectiveDeductionRatePct, 1);
      var mark = curRate !== null && Math.abs(curRate - p) < 0.005;
      return '<tr' + (mark ? ' class="is-highlight"' : '') + '><td>' + p + '%' + (mark ? ' (현재)' : '') + '</td><td>' + UI.escape(wonText(s.newAnnual)) +
        '</td><td>' + UI.escape(wonText(s.after.netMonthly)) + '</td><td>' + UI.escape(signedWon(s.netIncreaseMonthly)) +
        '</td><td>' + UI.escape(eff) + '</td></tr>';
    }).join('');
  }

  function bonusNote(r) {
    if (r.mode !== 'bonus' || !r.bonusInfo) {
      return '성과급·상여금을 따로 받는 경우에는 비교 방식에서 "성과급·상여금"을 고르면 지급 시 원천징수 예상과 연말정산 기준 실질 추가 수령액을 계산합니다.';
    }
    var bi = r.bonusInfo;
    var th = r.takeHomeRatePct === null ? '—' : pctText(r.takeHomeRatePct, 1);
    return '성과급 ' + wonText(bi.gross) + '을 받으면 지급할 때 소득세·지방소득세 약 ' + wonText(bi.withholdingTax) +
      '와 4대 보험료 약 ' + wonText(bi.withholdingInsurance) + '가 함께 원천징수되어 약 ' + wonText(bi.immediateNet) +
      '이 먼저 들어옵니다. 연말정산에서 연간 총급여로 다시 정산한 최종 실수령 증가액은 ' + signedWon(bi.settlementNet) +
      '(명목 성과급의 ' + th + ')입니다. 회사의 상여금 간이세액표 적용 방식(근무 기간 환산)에 따라 지급 월의 원천징수액은 달라질 수 있습니다.';
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var bonusMode = r.mode === 'bonus';
    var eff = r.effectiveDeductionRatePct === null ? '—' : pctText(r.effectiveDeductionRatePct, 1);
    var th = r.takeHomeRatePct === null ? '—' : pctText(r.takeHomeRatePct, 1);
    var cond = '현재 연봉 ' + wonText(r.currentAnnual) + ' (식대 비과세 ' + (r.mealIncluded ? '월 20만 원 포함' : '없음') +
      ' · 부양가족 ' + r.dependents + '명) → ' +
      (bonusMode ? '성과급 ' + wonText(r.nominalIncrease)
        : r.mode === 'rate' ? '연봉 ' + pctText(r.raisePct, 2) + ' 인상 → ' + wonText(r.newAnnual)
          : '희망 이직 연봉 ' + wonText(r.newAnnual));

    lastSummary =
      '[세후지갑 연봉 인상·성과급 계산]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + verdictOf(r) + '\n' +
      '· 현재 월 실수령 ' + wonText(r.before.netMonthly) + ' → 변경 후 월 실수령 ' + wonText(r.after.netMonthly) + ' (' + signedWon(r.netIncreaseMonthly) + ')\n' +
      '· 연 실수령 ' + wonText(r.before.netAnnual) + ' → ' + wonText(r.after.netAnnual) + ' (' + signedWon(r.netIncreaseAnnual) + ')\n' +
      '· 명목 증가 ' + wonText(r.nominalIncrease) + ' 중 세금·4대보험 ' + wonText(r.deductionIncreaseAnnual) + ' (' + eff + '), 손에 쥐는 비율 ' + th;

    lastCard = {
      title: '연봉 인상·성과급 실수령',
      subtitle: cond,
      headline: {
        label: bonusMode ? '성과급 실수령 증가액 (연)' : '월 실수령 증가액',
        value: bonusMode ? signedWon(r.netIncreaseAnnual) : signedWon(r.netIncreaseMonthly),
        sub: '연 ' + signedWon(r.netIncreaseAnnual) + ' · 명목 ' + wonText(r.nominalIncrease) + '의 ' + th + '가 손에'
      },
      rows: [
        { label: '현재 월 실수령액', value: wonText(r.before.netMonthly) },
        { label: '변경 후 월 실수령액', value: wonText(r.after.netMonthly) },
        { label: '명목 증가액', value: wonText(r.nominalIncrease) },
        { label: '세금·4대보험 차감 (증가분)', value: wonText(r.deductionIncreaseAnnual) },
        { label: '실효 한계공제율', value: eff },
        { label: '손에 쥐는 비율', value: th }
      ],
      notes: [
        '연봉 실수령액 계산기와 같은 2026년 4대 보험료율·근로소득 간이세액표 구조로 현재와 변경 후 실수령액을 각각 계산해 차이를 냈습니다.',
        '성과급은 연간 총급여에 포함해 연말정산 기준으로 계산했습니다. 지급 시 원천징수는 회사의 상여금 과세 방식과 근무 기간에 따라 달라질 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    syncMode();
    var input = readInput();
    var r = Calc.salaryRaiseCalc(input);
    last = r;
    lastInput = input;

    var statIds = ['out-sr-before-monthly', 'out-sr-after-monthly', 'out-sr-before-yearly', 'out-sr-after-yearly',
      'out-sr-nominal', 'out-sr-deduction', 'out-sr-effective', 'out-sr-takehome'];

    if (!r.valid) {
      setBadge(r);
      UI.text('out-sr-hero-label', '실수령 증가액');
      UI.text('out-sr-hero', '—');
      UI.text('out-sr-hero-sub', '현재 연봉을 입력하면 인상 후 실수령액을 계산합니다.');
      statIds.forEach(function (id) { UI.text(id, '—'); });
      UI.html('sr-compare-body', '');
      UI.html('sr-increase-body', '');
      UI.html('sr-scenario-body', '');
      UI.text('sr-summary', '현재 연봉과 비교 방식을 고르면 변경 후 실수령액과 실제 증가액을 계산합니다.');
      UI.text('sr-bonus-note', '');
      listWarnings('sr-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    var bonusMode = r.mode === 'bonus';
    var eff = r.effectiveDeductionRatePct === null ? '—' : pctText(r.effectiveDeductionRatePct, 1);
    var th = r.takeHomeRatePct === null ? '—' : pctText(r.takeHomeRatePct, 1);

    setBadge(r);
    UI.text('out-sr-hero-label', bonusMode ? '성과급 실수령 증가액 (연말정산 기준)' : '월 실수령 증가액');
    UI.text('out-sr-hero', bonusMode ? signedWon(r.netIncreaseAnnual) : signedWon(r.netIncreaseMonthly));
    UI.text('out-sr-hero-sub', bonusMode
      ? '월 환산 ' + signedWon(r.netIncreaseMonthly) + ' · 명목 성과급 ' + wonText(r.nominalIncrease) + ' (' + pctText(r.nominalPct, 1) + ')'
      : '연 ' + signedWon(r.netIncreaseAnnual) + ' · 명목 인상 ' + wonText(r.nominalIncrease) + ' (' + pctText(r.nominalPct, 2) + ')');

    UI.text('out-sr-before-monthly', wonText(r.before.netMonthly));
    UI.text('out-sr-after-monthly', wonText(r.after.netMonthly));
    UI.text('out-sr-before-yearly', wonText(r.before.netAnnual));
    UI.text('out-sr-after-yearly', wonText(r.after.netAnnual));
    UI.text('out-sr-nominal', signedWon(r.nominalIncrease));
    UI.text('out-sr-deduction', r.nominalIncrease > 0 ? wonText(r.deductionIncreaseAnnual) : '—');
    UI.text('out-sr-effective', eff);
    UI.text('out-sr-takehome', th);

    UI.html('sr-compare-body', compareHtml(r));
    UI.html('sr-increase-body', increaseHtml(r));
    UI.html('sr-scenario-body', scenarioHtml(input, r));
    UI.text('sr-bonus-note', bonusNote(r));

    var summary;
    if (bonusMode) {
      summary = '현재 연봉 ' + wonText(r.currentAnnual) + '에 성과급 ' + wonText(r.nominalIncrease) + '을 더하면 연 실수령액이 ' +
        signedWon(r.netIncreaseAnnual) + ' 늘어납니다(월 환산 ' + signedWon(r.netIncreaseMonthly) + '). 명목 성과급 중 세금·4대보험이 ' +
        eff + ' 빠지고 ' + th + '가 손에 남습니다.';
    } else if (r.direction === 'down') {
      summary = '변경 후 연봉 ' + wonText(r.newAnnual) + '은 현재 연봉보다 ' + wonText(Math.abs(r.nominalIncrease)) +
        ' 낮습니다. 연 실수령액은 ' + signedWon(r.netIncreaseAnnual) + '(월 ' + signedWon(r.netIncreaseMonthly) + ') 줄어듭니다.';
    } else if (r.direction === 'same') {
      summary = '현재 연봉 ' + wonText(r.currentAnnual) + '과 변경 후 연봉이 같아 실수령액 변동이 없습니다.';
    } else {
      summary = '연봉이 ' + wonText(r.nominalIncrease) + '(' + pctText(r.nominalPct, 2) + ') 오르면 월 실수령액은 ' +
        signedWon(r.netIncreaseMonthly) + ', 연 ' + signedWon(r.netIncreaseAnnual) + ' 늘어납니다. 명목 인상액 중 세금·4대보험이 ' +
        eff + ' 빠지고 ' + th + '가 손에 남습니다.';
    }
    UI.text('sr-summary', summary);

    listWarnings('sr-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('sr-form')) return;

    ['sr-current', 'sr-offer', 'sr-bonus'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    UI.bindDecimalInput($('sr-rate'), render);

    var form = $('sr-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'salary-raise.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-salary-raise-' + SHARE.stamp() + '.png'; },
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
