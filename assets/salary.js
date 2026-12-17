/* =========================================================
   연봉 실수령액 계산기 페이지 로직
   ---------------------------------------------------------
   mode ① 연봉으로 입력 ② 월급으로 입력
   계산은 calc-core.js 의 Calc.salaryNetPay 한 곳에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selVal(id, fallback) {
    var el = $(id);
    var v = el ? String(el.value || '') : '';
    return v ? v : fallback;
  }

  function readMode() {
    var el = $('sal-mode-monthly');
    return el && el.checked ? 'monthly' : 'annual';
  }

  function fmtWon(n) { return UI.won(n) + '원'; }

  function setAmountLabel(mode) {
    var label = $('sal-amount-label');
    if (label) label.textContent = mode === 'monthly' ? '월급 (세전)' : '연봉 (세전)';
    var hint = $('sal-amount-hint');
    if (hint) {
      hint.textContent = mode === 'monthly'
        ? '세전 월급입니다. 연봉은 ×12로 환산해 계산합니다.'
        : '세전 연봉입니다. 월급은 ÷12로 환산해 계산합니다.';
    }
    var unit = $('sal-amount-unit');
    if (unit) unit.textContent = mode === 'monthly' ? '원 / 월' : '원 / 년';
  }

  /* 입력 단위를 바꿉니다. 이전에 입력해 둔 금액이 있으면 그 값을 그대로 되살립니다. */
  var lastAmount = { annual: null, monthly: null };
  var activeMode = 'annual';

  function switchMode() {
    var mode = readMode();
    var field = $('sal-amount');
    if (!field) return;
    lastAmount[activeMode] = UI.parse(field.value);
    if (lastAmount[mode] != null) {
      field.value = UI.won(lastAmount[mode]);
    } else {
      var converted = mode === 'monthly'
        ? Math.round(UI.parse(field.value) / 12)
        : Math.round(UI.parse(field.value) * 12);
      lastAmount[mode] = converted;
      field.value = UI.won(converted);
    }
    activeMode = mode;
  }

  function renderBreakdown(res) {
    var ins = res.insurance;
    var tax = res.tax;
    var rows = [
      ['국민연금 (4.75%)', ins.pension],
      ['건강보험 (3.595%)', ins.health],
      ['장기요양보험 (건보료의 13.14%)', ins.ltc],
      ['고용보험 (0.9%)', ins.employment],
      ['소득세 (근로소득세)', tax.monthlyIncomeTax],
      ['지방소득세 (소득세의 10%)', tax.monthlyLocalTax]
    ];
    var body = rows.map(function (r) {
      return '<tr><td>' + UI.escape(r[0]) + '</td>' +
        '<td>' + fmtWon(r[1]) + '</td>' +
        '<td>' + fmtWon(r[1] * 12) + '</td></tr>';
    }).join('');
    body += '<tr class="is-highlight"><td>공제 합계</td>' +
      '<td>' + fmtWon(res.totalDeductionMonthly) + '</td>' +
      '<td>' + fmtWon(res.totalDeductionMonthly * 12) + '</td></tr>';
    body += '<tr><td>실수령액</td>' +
      '<td>' + fmtWon(res.netMonthly) + '</td>' +
      '<td>' + fmtWon(res.netMonthly * 12) + '</td></tr>';
    UI.html('sal-breakdown-body', body);
  }

  function renderTaxSteps(res) {
    var t = res.tax;
    var rows = [
      ['총급여 (연봉 − 비과세)', fmtWon(t.gross)],
      ['− 근로소득공제', '− ' + fmtWon(t.earnedDeduction)],
      ['= 근로소득금액', fmtWon(t.earnedIncome)],
      ['− 기본공제 (' + res.dependents + '명 × 150만 원)', '− ' + fmtWon(t.basicDeduction)],
      ['− 특별소득·세액공제 일부 (간이세액표)', '− ' + fmtWon(t.tableDeduction)],
      ['− 연금보험료공제 (국민연금 본인 부담)', '− ' + fmtWon(t.pensionDeduction)],
      ['= 과세표준', fmtWon(t.taxBase)],
      ['산출세액 (기본세율 ' + UI.pct(t.ratePct, 0) + ')', fmtWon(t.calculatedTax)],
      ['− 근로소득세액공제', '− ' + fmtWon(t.wageCredit)],
      ['− 자녀세액공제 (' + res.children + '명)', '− ' + fmtWon(t.childCredit)],
      ['= 결정세액 (연)', fmtWon(t.determinedTax)],
      ['÷ 12 = 월 소득세', fmtWon(t.monthlyIncomeTax)],
      ['지방소득세 (월)', fmtWon(t.monthlyLocalTax)]
    ];
    UI.html('sal-tax-body', rows.map(function (r) {
      return '<tr><td>' + UI.escape(r[0]) + '</td><td>' + UI.escape(r[1]) + '</td></tr>';
    }).join(''));
  }

  function renderWarnings(res) {
    var out = [];
    if (res.pensionCapApplied) {
      out.push('국민연금은 기준소득월액 상한 659만 원까지만 부과됩니다. 월 보수가 그보다 높아도 연금보험료는 313,020원(본인 부담)에서 더 늘지 않습니다.');
    }
    if (res.healthCapApplied) {
      out.push('건강보험료는 본인 부담 상한(월 4,591,740원)에 걸렸습니다. 보수월액이 약 1억 2,773만 원을 넘는 경우입니다.');
    }
    if (res.nonTaxableOverMeal) {
      out.push('식대 비과세는 월 20만 원까지입니다. 차량보조금처럼 따로 비과세되는 항목이 아니라면, 20만 원을 넘는 금액은 과세 대상이 되어 실제 실수령액은 계산보다 적을 수 있습니다.');
    }
    if (res.monthlyGross > 0 && res.netMonthly <= 0) {
      out.push('공제액이 월급보다 큽니다. 입력값을 확인하세요.');
    }
    var box = $('sal-warning');
    if (!box) return;
    if (!out.length) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = out.map(function (t) {
      return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>';
    }).join('');
  }

  function render() {
    var mode = readMode();
    setAmountLabel(mode);

    var amount = val('sal-amount');
    var input = {
      annualSalary: mode === 'annual' ? amount : 0,
      monthlySalary: mode === 'monthly' ? amount : 0,
      monthlyNonTaxable: val('sal-nontax'),
      dependents: selVal('sal-dependents', '1'),
      children: selVal('sal-children', '0')
    };

    var res = Calc.salaryNetPay(input);

    UI.text('out-sal-net', res.monthlyGross > 0 ? fmtWon(res.netMonthly) : '—');
    UI.text('out-sal-net-sub', res.monthlyGross > 0
      ? '세전 월급 ' + fmtWon(res.monthlyGross) + ' − 공제 ' + fmtWon(res.totalDeductionMonthly)
      : '연봉 또는 월급을 입력하세요');

    UI.text('out-sal-annual', res.monthlyGross > 0 ? fmtWon(res.netMonthly * 12) : '—');
    UI.text('out-sal-annual-sub', res.monthlyGross > 0 ? '세전 연봉 ' + fmtWon(res.annualGross) : '');
    UI.text('out-sal-deduct', res.monthlyGross > 0 ? fmtWon(res.totalDeductionMonthly) : '—');
    UI.text('out-sal-insurance', res.monthlyGross > 0 ? fmtWon(res.insurance.total) : '—');
    UI.text('out-sal-insurance-sub', res.monthlyGross > 0 ? '월급의 ' + UI.pct(res.insuranceRatePct, 2) : '');
    UI.text('out-sal-tax', res.monthlyGross > 0 ? fmtWon(res.tax.monthlyIncomeTax + res.tax.monthlyLocalTax) : '—');
    UI.text('out-sal-tax-sub', res.monthlyGross > 0 ? '월급의 ' + UI.pct(res.taxRatePct, 2) : '');
    UI.text('out-sal-rate', res.monthlyGross > 0 ? UI.pct(res.deductionRatePct, 2) : '—');
    UI.text('out-sal-base', res.monthlyGross > 0 ? fmtWon(res.monthlyBase) : '—');
    UI.text('out-sal-base-sub', res.monthlyGross > 0
      ? '비과세 ' + fmtWon(res.monthlyNonTaxable) + ' 제외'
      : '');

    renderBreakdown(res);
    renderTaxSteps(res);
    renderWarnings(res);

    var note;
    if (res.monthlyGross <= 0) {
      note = '연봉이나 월급을 입력하면 4대 보험과 소득세를 뺀 실수령액을 계산합니다.';
    } else {
      note = '세전 월급 ' + UI.shortWon(res.monthlyGross) + '에서 4대 보험 ' +
        UI.shortWon(res.insurance.total) + ', 소득세·지방소득세 ' +
        UI.shortWon(res.tax.monthlyIncomeTax + res.tax.monthlyLocalTax) +
        '을 빼면 월 ' + UI.shortWon(res.netMonthly) + '이 남습니다. 연간으로는 ' +
        UI.shortWon(res.netMonthly * 12) + '입니다.';
    }
    UI.text('sal-note', note);
  }

  function init() {
    var form = $('sal-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    activeMode = readMode();
    lastAmount[activeMode] = UI.parse($('sal-amount') ? $('sal-amount').value : '');

    UI.bindNumberInput($('sal-amount'), function () {
      var el = $('sal-amount');
      lastAmount[activeMode] = UI.parse(el ? el.value : '');
      render();
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    // 금액 단위(연봉/월급) 전환 — 라디오는 폼 밖 머리말에도 있어 따로 연결합니다.
    ['sal-mode-annual', 'sal-mode-monthly'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('change', function () {
        switchMode();
        render();
      });
    });

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
