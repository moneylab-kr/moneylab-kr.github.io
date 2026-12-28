/* =========================================================
   2026 연말정산 환급 계산기 페이지 로직
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.yearendSettlement 한 곳에서만 합니다.
   (연말정산 모의 계산: 소득공제 → 산출세액 → 세액공제 → 기납부 비교)
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastResult = null;
  var lastSummary = '';
  var lastCard = null;

  var NUM_IDS = ['ye-gross', 'ye-paid', 'ye-insurance', 'ye-credit', 'ye-debit', 'ye-market',
    'ye-transit', 'ye-culture', 'ye-savings', 'ye-irp', 'ye-rent', 'ye-rent-months',
    'ye-medical', 'ye-education', 'ye-donation'];

  /* ---------- 공유 링크에 담을 현재 조건 ---------- */
  function contextParams() {
    return {
      gross: val('ye-gross'),
      deps: val('ye-deps'),
      children: val('ye-children'),
      paid: val('ye-paid'),
      ins: val('ye-insurance'),
      paidAuto: checked('ye-paid-auto') ? '1' : '0',
      insAuto: checked('ye-ins-auto') ? '1' : '0',
      credit: val('ye-credit'),
      debit: val('ye-debit'),
      market: val('ye-market'),
      transit: val('ye-transit'),
      culture: val('ye-culture'),
      savings: val('ye-savings'),
      irp: val('ye-irp'),
      rent: val('ye-rent'),
      months: val('ye-rent-months'),
      medical: val('ye-medical'),
      education: val('ye-education'),
      donation: val('ye-donation')
    };
  }

  /* ---------- 공유 링크로 들어온 조건 복원 ---------- */
  function applyParams(q) {
    var applied = false;

    var gross = UI.parse(q.gross);
    if (q.gross != null && gross > 0 && $('ye-gross')) {
      $('ye-gross').value = UI.won(gross);
      applied = true;
    }

    /* 금액 입력값(0원도 유효한 값이라 q.xxx != null 이면 반영) */
    var MONEY = [
      ['paid', 'ye-paid'], ['ins', 'ye-insurance'], ['credit', 'ye-credit'], ['debit', 'ye-debit'],
      ['market', 'ye-market'], ['transit', 'ye-transit'], ['culture', 'ye-culture'],
      ['savings', 'ye-savings'], ['irp', 'ye-irp'], ['rent', 'ye-rent'],
      ['medical', 'ye-medical'], ['education', 'ye-education'], ['donation', 'ye-donation']
    ];
    for (var i = 0; i < MONEY.length; i++) {
      var key = MONEY[i][0], id = MONEY[i][1];
      if (q[key] == null) continue;
      var amount = UI.parse(q[key]);
      if (amount < 0 || !$(id)) continue;
      $(id).value = UI.won(amount);
      applied = true;
    }

    var deps = UI.parse(q.deps);
    if (q.deps != null && deps >= 1 && $('ye-deps')) {
      $('ye-deps').value = String(Math.round(deps));
      applied = true;
    }
    var children = UI.parse(q.children);
    if (q.children != null && children >= 0 && $('ye-children')) {
      $('ye-children').value = String(Math.round(children));
      applied = true;
    }
    var months = UI.parse(q.months);
    if (q.months != null && months >= 1 && $('ye-rent-months')) {
      $('ye-rent-months').value = String(Math.round(Math.min(months, 12)));
      applied = true;
    }

    /* 자동 추정 스위치를 링크에 함께 담는다(22차) — 없으면 기존 링크 호환: 값이 있을 때만 자동 추정을 끕니다. */
    if (q.paidAuto === '0' || q.paidAuto === '1') { if ($('ye-paid-auto')) $('ye-paid-auto').checked = q.paidAuto === '1'; }
    else if (q.paid != null && $('ye-paid-auto')) $('ye-paid-auto').checked = false;
    if (q.insAuto === '0' || q.insAuto === '1') { if ($('ye-ins-auto')) $('ye-ins-auto').checked = q.insAuto === '1'; }
    else if (q.ins != null && $('ye-ins-auto')) $('ye-ins-auto').checked = false;

    return applied;
  }

  /* ---------- 현재 입력을 계산 함수 입력으로 ---------- */
  function currentInput() {
    return {
      gross: val('ye-gross'),
      dependents: val('ye-deps'),
      children: val('ye-children'),
      paidTax: val('ye-paid'),
      paidAuto: checked('ye-paid-auto'),
      insurance: val('ye-insurance'),
      insuranceAuto: checked('ye-ins-auto'),
      credit: val('ye-credit'),
      debit: val('ye-debit'),
      market: val('ye-market'),
      transit: val('ye-transit'),
      culture: val('ye-culture'),
      savings: val('ye-savings'),
      irp: val('ye-irp'),
      monthlyRent: val('ye-rent'),
      rentMonths: val('ye-rent-months'),
      medical: val('ye-medical'),
      education: val('ye-education'),
      donation: val('ye-donation')
    };
  }

  /* ---------- 교차 추천에 넘길 값 ---------- */
  function recoValues() {
    var r = lastResult;
    if (!r) return {};
    var out = {
      salary: r.gross,
      children: val('ye-children'),
      credit: val('ye-credit'),
      debit: val('ye-debit'),
      market: val('ye-market'),
      transit: val('ye-transit'),
      culture: val('ye-culture')
    };
    if (r.creditDetail.pensionEligible > 0 || val('ye-savings') > 0) {
      out.savings = val('ye-savings');
    }
    var irp = val('ye-irp');
    if (irp > 0) out.irp = irp;
    return out;
  }

  /* ---------- 자동 추정값을 입력창에 반영 ---------- */
  function syncAutoFields(input) {
    var paidEl = $('ye-paid');
    var insEl = $('ye-insurance');
    if (!paidEl || !insEl) return;

    if (checked('ye-paid-auto')) {
      var estimate = Calc.yearendPaidEstimate(input.gross, input.dependents, input.children);
      paidEl.value = UI.won(estimate);
      paidEl.readOnly = true;
    } else {
      paidEl.readOnly = false;
    }

    if (checked('ye-ins-auto')) {
      var ins = Calc.yearendInsuranceEstimate(input.gross);
      insEl.value = UI.won(ins.total);
      insEl.readOnly = true;
    } else {
      insEl.readOnly = false;
    }
  }

  function renderMessages(result) {
    var box = $('out-tip-list');
    if (!box) return;
    var list = result.messages && result.messages.length ? result.messages : [
      '입력한 조건에서 크게 놓치고 있는 공제는 없습니다. 연말정산 간소화 자료가 열리면 실제 공제 금액으로 다시 확인하세요.'
    ];
    box.innerHTML = list.map(function (text) {
      return '<li>' + UI.escape(text) + '</li>';
    }).join('');
  }

  function renderDeductionTable(result) {
    UI.html('deduction-body', result.deductionItems.map(function (row) {
      return '<tr><td>' + UI.escape(row.label) + '</td><td>' + UI.won(row.amount) + '원</td>' +
        '<td>' + UI.pct(result.gross > 0 ? row.amount / result.gross * 100 : 0, 1) + '</td></tr>';
    }).join('') +
      '<tr class="is-highlight"><td>소득공제 합계</td><td>' + UI.won(result.deductionTotal) + '원</td>' +
      '<td>' + UI.pct(result.gross > 0 ? result.deductionTotal / result.gross * 100 : 0, 1) + '</td></tr>');

    UI.text('out-deduction-total',
      '소득공제 합계 ' + UI.won(result.deductionTotal) + '원 · 과세표준 ' + UI.won(result.taxBase) +
      '원 (총급여의 ' + UI.pct(result.gross > 0 ? result.taxBase / result.gross * 100 : 0, 1) + ')');
  }

  function renderCreditTable(result) {
    var rows = result.creditItems.map(function (row) {
      return '<tr><td>' + UI.escape(row.label) + '</td><td>' + UI.won(row.amount) + '원</td>' +
        '<td class="muted-nowrap note-col">' + UI.escape(row.note) + '</td></tr>';
    }).join('');

    var total = '<tr class="is-highlight"><td>세액공제 합계</td><td>' + UI.won(result.creditTotal) + '원</td>' +
      '<td class="muted-nowrap note-col">산출세액에서 차감</td></tr>';

    if (result.creditUnused > 0) {
      total += '<tr><td>쓰이지 못한 공제</td><td>' + UI.won(result.creditUnused) + '원</td>' +
        '<td class="muted-nowrap note-col">산출세액 초과분</td></tr>';
    }
    UI.html('credit-body', rows + total);

    if (result.creditUnused > 0) {
      UI.text('out-credit-note',
        '산출세액 ' + UI.won(result.calcTax) + '원보다 세액공제 합계가 ' + UI.won(result.creditUnused) +
        '원 많아, 초과분은 실제로 쓰이지 못하고 결정세액은 0원이 됩니다. 이 상태라면 연금저축을 더 넣어도 환급은 늘지 않습니다.');
    } else {
      UI.text('out-credit-note',
        '산출세액 ' + UI.won(result.calcTax) + '원에서 세액공제 ' + UI.won(result.creditTotal) +
        '원을 빼면 결정세액(소득세) ' + UI.won(result.determined) + '원이고, 여기에 지방소득세 ' +
        UI.won(result.localTax) + '원을 더한 ' + UI.won(result.determinedTotal) + '원이 올해 낼 세금입니다.');
    }
  }

  /* 같은 공제 조건으로 총급여만 바꿔 본 표 */
  function renderGrossTable(input) {
    var body = $('ye-gross-table-body');
    if (!body) return;
    var base = input;
    var list = [30000000, 40000000, 50000000, 60000000, 80000000];
    var hasCurrent = list.indexOf(base.gross) >= 0;
    if (base.gross > 0 && !hasCurrent) {
      list.push(base.gross);
      list.sort(function (a, b) { return a - b; });
    }

    UI.html('ye-gross-table-body', list.map(function (amount) {
      var plan = Calc.yearendSettlement({
        gross: amount,
        dependents: base.dependents,
        children: base.children,
        paidAuto: true,
        insuranceAuto: true,
        credit: base.credit,
        debit: base.debit,
        market: base.market,
        transit: base.transit,
        culture: base.culture,
        savings: base.savings,
        irp: base.irp,
        monthlyRent: base.monthlyRent,
        rentMonths: base.rentMonths,
        medical: base.medical,
        education: base.education,
        donation: base.donation
      });
      var diffText = plan.refund > 0
        ? '<strong>' + UI.won(plan.refund) + '원 환급</strong>'
        : (plan.additional > 0 ? UI.won(plan.additional) + '원 추가납부' : '±0원');
      var cls = amount === base.gross ? ' class="is-highlight"' : '';
      return '<tr' + cls + '><td>' + UI.won(amount) + '원</td>' +
        '<td>' + UI.won(plan.calcTax) + '원</td>' +
        '<td>' + UI.won(plan.determinedTotal) + '원</td>' +
        '<td>' + diffText + '</td></tr>';
    }).join(''));

    UI.text('out-gross-note',
      '지금 입력한 공제 조건(카드·연금계좌·월세·의료비 등)이 그대로라고 가정하고, 총급여만 바꿔 본 표입니다. ' +
      '기납부세액은 각 총급여의 간이세액으로 추정했습니다. 강조된 줄이 지금 계산 중인 총급여입니다.');
  }

  function render() {
    var input = currentInput();
    syncAutoFields(input);
    input = currentInput();   // 자동 추정값을 반영한 뒤 다시 읽습니다.

    var result = Calc.yearendSettlement(input);
    lastResult = result;

    UI.text('out-basis', '2026년 귀속 · 총급여 ' + UI.shortWon(result.gross, false) + ' 기준');

    /* 핵심: 환급액 또는 추가납부액 */
    if (result.valid) {
      if (result.refund > 0) {
        UI.text('out-refund-label', '예상 환급액 (돌려받을 세금)');
        UI.text('out-refund', UI.won(result.refund) + '원');
      } else if (result.additional > 0) {
        UI.text('out-refund-label', '예상 추가납부액 (더 낼 세금)');
        UI.text('out-refund', UI.won(result.additional) + '원');
      } else {
        UI.text('out-refund-label', '환급·추가납부 없음');
        UI.text('out-refund', '0원');
      }
      UI.text('out-refund-sub',
        '기납부 ' + UI.won(result.paidTotal) + '원 − 결정세액 ' + UI.won(result.determinedTotal) +
        '원 (소득세 + 지방소득세 10%)');
    } else {
      UI.text('out-refund-label', '예상 환급액');
      UI.text('out-refund', '—');
      UI.text('out-refund-sub', '총급여를 입력하면 환급액 또는 추가납부액이 계산됩니다.');
    }

    UI.text('out-taxbase', UI.won(result.taxBase) + '원');
    UI.text('out-calctax', UI.won(result.calcTax) + '원');
    UI.text('out-credit-total', UI.won(result.creditTotal) + '원');
    UI.text('out-determined', UI.won(result.determinedTotal) + '원');
    UI.text('out-paid', UI.won(result.paidTotal) + '원');
    UI.text('out-effective', UI.pct(result.effectiveRatePct, 2));
    UI.text('out-marginal', UI.pct(result.marginalRatePct, 0));

    UI.text('out-paid-note',
      result.paidAuto
        ? '기납부세액을 간이세액표(총급여·부양가족·자녀 수 기준)로 추정했습니다. 원천징수영수증의 기납부세액을 직접 넣으면 더 정확합니다.'
        : '원천징수영수증에 적힌 기납부세액(소득세)을 그대로 사용했습니다. 지방소득세는 소득세의 10%로 계산했습니다.');

    renderDeductionTable(result);
    renderCreditTable(result);
    renderMessages(result);

    var box = $('ye-warning');
    if (box) {
      var warns = [];
      if (result.paidAuto) {
        warns.push('기납부세액은 간이세액표 기준 추정치입니다. 실제 원천징수액과 다르면 환급액도 달라집니다.');
      }
      if (result.insuranceAuto) {
        warns.push('4대 보험료 소득공제는 총급여와 2026년 요율로 추정했습니다(국민연금 기준소득월액 상한 적용). 원천징수영수증의 공제 금액과 다를 수 있습니다.');
      }
      if (warns.length) {
        box.hidden = false;
        box.innerHTML = warns.map(function (t) {
          return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>';
        }).join('');
      } else {
        box.hidden = true;
        box.innerHTML = '';
      }
    }

    /* 한 줄 요약 + 공유 */
    if (result.valid) {
      var diffPhrase = result.refund > 0
        ? '약 ' + UI.won(result.refund) + '원을 돌려받습니다'
        : (result.additional > 0 ? '약 ' + UI.won(result.additional) + '원을 더 내야 합니다' : '환급도 추가납부도 없습니다');

      UI.text('ye-summary',
        '총급여 ' + UI.won(result.gross) + '원, 부양가족 ' + result.dependents + '명 기준으로 2026년 귀속 연말정산에서 ' +
        diffPhrase + '. 결정세액은 ' + UI.won(result.determinedTotal) + '원(소득세 ' + UI.won(result.determined) +
        '원 + 지방소득세 ' + UI.won(result.localTax) + '원), 기납부세액은 ' + UI.won(result.paidTotal) + '원입니다.');

      var cond = '총급여 ' + UI.won(result.gross) + '원 · 부양가족 ' + result.dependents + '명(자녀 ' + result.children + '명)' +
        ' · 카드 ' + UI.won(result.card.totalSpent) + '원 · 연금계좌 ' + UI.won(val('ye-savings') + val('ye-irp')) + '원' +
        (val('ye-rent') > 0 ? ' · 월세 ' + UI.won(val('ye-rent')) + '원' : '');

      lastSummary =
        '[세후지갑 연말정산 환급 계산기]\n' +
        '조건: ' + cond + '\n' +
        '· ' + (result.refund > 0 ? '예상 환급액: ' + UI.won(result.refund) + '원' :
          (result.additional > 0 ? '예상 추가납부액: ' + UI.won(result.additional) + '원' : '환급·추가납부 없음')) + '\n' +
        '· 결정세액: ' + UI.won(result.determinedTotal) + '원 (소득세 ' + UI.won(result.determined) + ' + 지방 ' + UI.won(result.localTax) + ')\n' +
        '· 기납부세액: ' + UI.won(result.paidTotal) + '원' + (result.paidAuto ? ' (간이세액 추정)' : '') + '\n' +
        '· 과세표준: ' + UI.won(result.taxBase) + '원 → 산출세액 ' + UI.won(result.calcTax) + '원\n' +
        '· 세액공제 합계: ' + UI.won(result.creditTotal) + '원 (연금계좌 ' + UI.won(result.creditDetail.pension) +
        ' · 월세 ' + UI.won(result.creditDetail.rent) + ' · 근로소득 ' + UI.won(result.creditDetail.wage) + ')\n' +
        '· 실효세율: ' + UI.pct(result.effectiveRatePct, 2);

      lastCard = {
        title: '2026 연말정산 환급 계산기',
        subtitle: cond,
        headline: {
          label: result.refund > 0 ? '예상 환급액' : (result.additional > 0 ? '예상 추가납부액' : '환급·추가납부'),
          value: UI.won(result.refund > 0 ? result.refund : result.additional) + '원',
          sub: '결정세액 ' + UI.won(result.determinedTotal) + '원 · 기납부세액 ' + UI.won(result.paidTotal) + '원'
        },
        rows: [
          { label: '과세표준', value: UI.won(result.taxBase) + '원' },
          { label: '산출세액', value: UI.won(result.calcTax) + '원' },
          { label: '세액공제 합계', value: UI.won(result.creditTotal) + '원' },
          { label: '결정세액 (소득세+지방)', value: UI.won(result.determinedTotal) + '원' },
          { label: '기납부세액 (소득세+지방)', value: UI.won(result.paidTotal) + '원' },
          { label: '실효세율', value: UI.pct(result.effectiveRatePct, 2) }
        ],
        notes: [
          '2026년 귀속 세법·요율 기준 참고용 추정치입니다.',
          result.paidAuto
            ? '기납부세액은 간이세액표로 추정했습니다. 원천징수영수증과 다르면 실제 환급액도 달라집니다.'
            : '원천징수영수증의 기납부세액을 기준으로 계산했습니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      UI.text('ye-summary', '총급여를 입력하면 2026년 귀속 연말정산 예상 환급액이 계산됩니다.');
      lastSummary = '';
      lastCard = null;
    }

    renderGrossTable(input);

    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('ye-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    NUM_IDS.forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['ye-deps', 'ye-children', 'ye-rent-months'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    /* 자동 추정 체크박스를 끄고 직접 입력할 때 바로 반영 */
    ['ye-paid-auto', 'ye-ins-auto'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'yearend.html',
        context: contextParams,
        apply: function (q) {
          var applied = applyParams(q);
          render();
          return applied;
        },
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-yearend-' + SHARE.stamp() + '.png'; },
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

      /* 추적 파라미터(utm 등)만 달린 링크로 들어온 경우 복원 실패 안내를 띄우지 않습니다.
         24차: 이어하기 묶음 파라미터(?s=)도 조건으로 인정합니다. */
      var query = SHARE.parseQuery((typeof location !== 'undefined' && location.search) || '');
      var keys = Object.keys(contextParams());
      var known = (typeof query.s === 'string' && query.s !== '') || keys.some(function (k) { return query[k] != null; });
      if (!known && Object.keys(query).length) {
        var st = $('result-status');
        if (st) { st.hidden = true; st.textContent = ''; }
      }
    }

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
