/* =========================================================
   증여세 · 상속세 계산기 페이지 로직
   - 계산은 calc-core.js의 Calc.giftTaxOf / Calc.inheritanceTaxOf 에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function textVal(id) { var el = $(id); return el ? String(el.value) : ''; }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastResult = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentMode() {
    return checked('mode-inherit') ? 'inherit' : 'gift';
  }

  function hasSpouse() {
    return !checked('inh-spouse-no');
  }

  function collectGiftInput() {
    return {
      relation: textVal('gift-relation') || 'ascAdult',
      amount: val('gift-amount'),
      priorAmount: val('gift-prior'),
      priorPaid: val('gift-prior-paid'),
      marriageBirth: checked('gift-mb'),
      generationSkip: checked('gift-skip')
    };
  }

  function collectInheritInput() {
    return {
      estate: val('inh-estate'),
      debt: val('inh-debt'),
      funeral: val('inh-funeral'),
      bongan: checked('inh-bongan'),
      finance: val('inh-finance'),
      hasSpouse: hasSpouse(),
      spouseActual: val('inh-spouse-amount'),
      children: textVal('inh-children'),
      minorYears: val('inh-minor-years'),
      elders: textVal('inh-elders')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    if (currentMode() === 'inherit') {
      return {
        mode: 'inherit',
        estate: val('inh-estate'),
        debt: val('inh-debt'),
        funeral: val('inh-funeral'),
        bongan: checked('inh-bongan') ? '1' : '0',
        finance: val('inh-finance'),
        spouse: hasSpouse() ? '1' : '0',
        spouseAmt: val('inh-spouse-amount'),
        children: textVal('inh-children'),
        minorYears: val('inh-minor-years'),
        elders: textVal('inh-elders')
      };
    }
    return {
      mode: 'gift',
      relation: textVal('gift-relation'),
      amount: val('gift-amount'),
      prior: val('gift-prior'),
      paid: val('gift-prior-paid'),
      mb: checked('gift-mb') ? '1' : '0',
      skip: checked('gift-skip') ? '1' : '0'
    };
  }

  function checkRadio(id) {
    var el = $(id);
    if (el) { el.checked = true; return true; }
    return false;
  }

  function setCheck(id, on) {
    var el = $(id);
    if (!el) return false;
    el.checked = !!on;
    return true;
  }

  function setMoney(id, raw) {
    var el = $(id);
    if (!el || raw === undefined || raw === null || String(raw).trim() === '') return false;
    var n = UI.parse(raw);
    if (!isFinite(n) || n < 0) return false;
    el.value = UI.won(n);
    return true;
  }

  function applyParams(q) {
    var applied = false;

    if (q.mode === 'gift' && checkRadio('mode-gift')) applied = true;
    if (q.mode === 'inherit' && checkRadio('mode-inherit')) applied = true;

    if (q.relation != null && $('gift-relation') && Calc.GIFT_DEDUCTIONS[q.relation]) {
      $('gift-relation').value = q.relation;
      applied = true;
    }
    if (setMoney('gift-amount', q.amount)) applied = true;
    if (setMoney('gift-prior', q.prior)) applied = true;
    if (setMoney('gift-prior-paid', q.paid)) applied = true;
    if (q.mb === '1' && setCheck('gift-mb', true)) applied = true;
    if (q.mb === '0' && setCheck('gift-mb', false)) applied = true;
    if (q.skip === '1' && setCheck('gift-skip', true)) applied = true;
    if (q.skip === '0' && setCheck('gift-skip', false)) applied = true;

    if (setMoney('inh-estate', q.estate)) applied = true;
    if (setMoney('inh-debt', q.debt)) applied = true;
    if (setMoney('inh-funeral', q.funeral)) applied = true;
    if (q.bongan === '1' && setCheck('inh-bongan', true)) applied = true;
    if (q.bongan === '0' && setCheck('inh-bongan', false)) applied = true;
    if (setMoney('inh-finance', q.finance)) applied = true;
    if (q.spouse === '1' && checkRadio('inh-spouse-yes')) applied = true;
    if (q.spouse === '0' && checkRadio('inh-spouse-no')) applied = true;
    if (setMoney('inh-spouse-amount', q.spouseAmt)) applied = true;
    if (q.children != null && $('inh-children')) {
      $('inh-children').value = String(q.children);
      applied = true;
    }
    if (setMoney('inh-minor-years', q.minorYears)) applied = true;
    if (q.elders != null && $('inh-elders')) {
      $('inh-elders').value = String(q.elders);
      applied = true;
    }

    return applied;
  }

  function recoValues() {
    return {};
  }

  /* ---------- 증여세 표 ---------- */
  function rowHtml(row, highlight) {
    return '<tr' + (highlight ? ' class="is-highlight"' : '') + '><td>' + UI.escape(row[0]) + '</td><td>' +
      row[1] + '</td><td class="muted-nowrap note-col">' + UI.escape(row[2]) + '</td></tr>';
  }

  function renderGiftDetail(g) {
    var body = $('detail-body');
    if (!body) return;
    if (!g.valid) {
      body.innerHTML = '<tr><td colspan="3" class="muted-nowrap">증여재산가액을 입력하면 계산 내역이 표시됩니다.</td></tr>';
      return;
    }

    var rows = [];
    rows.push(['이번 증여재산가액', UI.won(g.amount) + '원', '2026년 12월 시가 기준']);
    rows.push(['10년 이내 기증여재산가액', g.priorAmount > 0 ? '+ ' + UI.won(g.priorAmount) + '원' : '0원',
      g.priorAmount > 0 ? '같은 사람에게서 받은 재산 합산' : '합산할 기증여 없음']);
    rows.push(['증여세 과세가액', UI.won(g.totalGift) + '원', '이번 증여 + 10년 이내 기증여']);
    rows.push(['증여재산공제', '− ' + UI.won(g.deduction) + '원',
      g.relationLabel + ' · 10년 합산 한도 ' + UI.won(g.deductionLimit) + '원']);
    if (g.marriageBirth) {
      rows.push(['혼인·출산 증여재산공제', '− ' + UI.won(g.marriageBirthDeduction) + '원',
        '직계존속 · 기본 공제와 별도 1억 원 한도']);
    }
    rows.push(['과세표준', UI.won(g.taxBase) + '원', '과세가액 − 공제']);

    var basis = g.bracket.label;
    if (g.bracket.deduction > 0) basis += ' · 누진공제 ' + UI.won(g.bracket.deduction) + '원';
    rows.push(['적용세율', UI.pct(g.bracket.ratePct, 0), basis]);
    rows.push(['산출세액', UI.won(g.computedTax) + '원',
      g.bracket.belowMin ? '과세표준 50만 원 미만은 과세하지 않음' : '과세표준 × 세율 − 누진공제']);
    if (g.generationSkip) {
      rows.push(['세대생략 할증', '+ ' + UI.won(g.surcharge) + '원',
        '산출세액의 ' + g.surchargeRatePct + '%' +
        (g.surchargeRatePct === 40 ? ' (미성년 · 합산 증여재산 20억 원 초과)' : ' (조부모 → 손자녀)')]);
    }
    if (g.priorPaidCredit > 0) {
      rows.push(['기납부세액 공제', '− ' + UI.won(g.priorPaidCredit) + '원', '종전 증여세 기납부세액 (한도 적용)']);
    }
    rows.push(['신고세액공제', '− ' + UI.won(g.filingCredit) + '원',
      '기한 내 신고 시 ' + UI.won(g.taxBeforeCredit - g.priorPaidCredit) + '원의 3%']);

    var html = rows.map(function (r) { return rowHtml(r, false); }).join('') +
      rowHtml(['최종 납부세액', UI.won(g.finalTax) + '원',
        g.totalGift > 0 ? '증여재산의 ' + UI.pct(g.effectiveRatePct, 2) : ''], true);
    body.innerHTML = html;
  }

  /* ---------- 상속세 표 ---------- */
  function renderInheritDetail(h) {
    var body = $('detail-body');
    if (!body) return;
    if (!h.valid) {
      body.innerHTML = '<tr><td colspan="3" class="muted-nowrap">상속재산가액을 입력하면 계산 내역이 표시됩니다.</td></tr>';
      return;
    }

    var rows = [];
    rows.push(['상속재산가액', UI.won(h.estate) + '원', '채무·장례비 차감 전']);
    rows.push(['공과금·채무', h.debt > 0 ? '− ' + UI.won(h.debt) + '원' : '0원', '상속개시일 현재 피상속인의 채무·공과금']);
    rows.push(['장례비용', h.funeralDeduction > 0 ? '− ' + UI.won(h.funeralDeduction) + '원' : '0원',
      h.funeralDeduction > 0
        ? '직접 장례비 ' + UI.won(h.funeralDirect) + '원' +
          (h.funeralBongan > 0 ? ' + 봉안·자연장지 ' + UI.won(h.funeralBongan) + '원' : '') + ' (500만~1,000만 원)'
        : '해당 없음']);
    rows.push(['상속세 과세가액', UI.won(h.taxableEstate) + '원', '상속재산 − 공과금·채무·장례비']);
    rows.push(['기초공제', UI.won(h.basicDeduction) + '원', '모든 상속에 기본 적용']);
    if (h.childDeduction > 0) {
      rows.push(['자녀공제', UI.won(h.childDeduction) + '원', '자녀 1명당 5,000만 원']);
    }
    if (h.minorDeduction > 0) {
      rows.push(['미성년자공제', UI.won(h.minorDeduction) + '원', '1,000만 원 × 19세까지 남은 연수']);
    }
    if (h.elderDeduction > 0) {
      rows.push(['연로자공제', UI.won(h.elderDeduction) + '원', '65세 이상 1명당 5,000만 원']);
    }
    rows.push(['기초·인적공제 합계', UI.won(h.personalTotal) + '원', '기초공제 + 그 밖의 인적공제']);
    if (h.basicMode === 'lump') {
      rows.push(['적용 공제 (일괄공제)', '− ' + UI.won(h.basicOrLump) + '원',
        '일괄공제 5억 원이 기초·인적공제 ' + UI.won(h.personalTotal) + '원보다 유리']);
    } else if (h.spouseOnly) {
      rows.push(['적용 공제 (기초·인적공제)', '− ' + UI.won(h.basicOrLump) + '원', '배우자 단독 상속은 일괄공제 적용 불가']);
    } else {
      rows.push(['적용 공제 (기초·인적공제)', '− ' + UI.won(h.basicOrLump) + '원',
        '기초·인적공제가 일괄공제 5억 원보다 유리']);
    }
    if (h.hasSpouse) {
      rows.push(['배우자 상속공제', '− ' + UI.won(h.spouseDeduction) + '원',
        '실제 상속액 ' + UI.won(h.spouseActual) + '원 · 법정상속분 ' + UI.pct(h.spouseLegalSharePct, 2) +
        ' · 한도 ' + UI.won(h.spouseLimit) + '원 (최소 5억·최대 30억)']);
    }
    rows.push(['금융재산 상속공제', h.financeDeduction > 0 ? '− ' + UI.won(h.financeDeduction) + '원' : '0원',
      h.financeDeduction > 0
        ? '순금융재산 ' + UI.won(h.finance) + '원 기준 (2천만 원 이하 전액, 초과 시 20%, 최대 2억)'
        : '순금융재산 없음']);
    rows.push(['상속공제 합계', '− ' + UI.won(h.totalDeduction) + '원',
      h.deductionCapApplied ? '상속세 과세가액 한도 적용' : '과세가액 이내']);
    rows.push(['과세표준', UI.won(h.taxBase) + '원', '과세가액 − 상속공제']);

    var basis = h.bracket.label;
    if (h.bracket.deduction > 0) basis += ' · 누진공제 ' + UI.won(h.bracket.deduction) + '원';
    rows.push(['적용세율', UI.pct(h.bracket.ratePct, 0), basis]);
    rows.push(['산출세액', UI.won(h.computedTax) + '원',
      h.bracket.belowMin ? '과세표준 50만 원 미만은 과세하지 않음' : '과세표준 × 세율 − 누진공제']);
    rows.push(['신고세액공제', '− ' + UI.won(h.filingCredit) + '원', '기한 내 신고 시 산출세액의 3%']);

    var html = rows.map(function (r) { return rowHtml(r, false); }).join('') +
      rowHtml(['최종 납부세액', UI.won(h.finalTax) + '원',
        h.estate > 0 ? '상속재산의 ' + UI.pct(h.effectiveRatePct, 2) : ''], true);
    body.innerHTML = html;
  }

  /* ---------- 절세 팁 ---------- */
  function renderTips(mode, r) {
    var list = $('tip-list');
    if (!list) return;
    var tips = [];

    if (mode === 'gift') {
      var g = r;
      var usedDeduction = g.deduction + g.marriageBirthDeduction;
      if (g.valid) {
        if (g.taxBase === 0) {
          var room = g.marriageBirth ? g.remainingWithMb : g.remainingBasic;
          tips.push('이번 증여는 공제 한도 안이라 증여세가 0원입니다. 같은 관계의 공제 한도는 10년마다 다시 적용됩니다.' +
            (room > 0 ? ' 이번 기준으로 공제 한도까지 ' + UI.won(room) + '원이 남았습니다.' : ''));
        } else {
          tips.push('이번 증여재산 ' + UI.won(g.totalGift) + '원 중 ' + UI.won(usedDeduction) +
            '원까지 공제되고 나머지 ' + UI.won(Math.max(0, g.totalGift - usedDeduction)) +
            '원에 세금이 붙었습니다. 증여 시기를 나누면 10년마다 같은 한도가 다시 생깁니다.');
        }
      }
      var isAsc = g.relation === 'ascAdult' || g.relation === 'ascMinor';
      if (isAsc && !g.marriageBirth) {
        tips.push('혼인신고 전후 2년 또는 자녀 출산·입양일부터 2년 이내 증여라면 혼인·출산 증여재산공제 1억 원을 기본 공제와 별도로 더 받을 수 있습니다.');
      }
      if (g.relation !== 'spouse') {
        tips.push('배우자에게 증여하면 10년 합산 6억 원까지 공제됩니다. 부부 간 증여는 다른 관계의 공제 한도와 따로 셉니다.');
      }
      if (g.generationSkip) {
        tips.push('세대생략 할증은 산출세액의 ' + g.surchargeRatePct +
          '%를 더합니다. 자녀에게 먼저 증여한 뒤 손자녀에게 넘기는 것과 세 부담을 비교해 보세요.');
      }
      if (g.priorAmount > 0) {
        tips.push('10년 이내 기증여 ' + UI.won(g.priorAmount) +
          '원을 합산했습니다. 증여일로부터 10년이 지난 재산은 합산과 공제 사용액에서 빠집니다.');
      }
      tips.push('신고·납부 기한은 증여받은 날이 속하는 달의 말일부터 3개월입니다. 기한 안에 신고하면 산출세액의 3%를 신고세액공제로 뺍니다.');
    } else {
      var h = r;
      if (h.valid) {
        if (h.spouseOnly) {
          tips.push('배우자 단독 상속이면 일괄공제 5억 원은 쓸 수 없고 기초공제 2억 원과 그 밖의 인적공제만 적용됩니다.');
        } else if (h.basicMode === 'lump') {
          tips.push('일괄공제 5억 원이 기초공제 2억 원 + 인적공제 ' + UI.won(h.personalTotal - h.basicDeduction) +
            '원보다 유리해 일괄공제를 적용했습니다.');
        } else {
          tips.push('기초공제 2억 원 + 인적공제 ' + UI.won(h.personalTotal - h.basicDeduction) +
            '원이 일괄공제 5억 원보다 유리해 기초·인적공제를 적용했습니다.');
        }
      }
      if (h.hasSpouse) {
        tips.push('배우자 상속공제는 실제 상속액을 기준으로 최소 5억 원, 최대 30억 원까지 공제됩니다. 상속세 신고기한 다음 날부터 9개월 안에 배우자 상속재산을 분할·신고해야 인정됩니다.');
      } else {
        tips.push('배우자가 있다면 실제 상속액과 법정상속분 한도 안에서 최소 5억 원, 최대 30억 원까지 배우자 상속공제를 받을 수 있습니다.');
      }
      if (h.finance > 0) {
        tips.push('금융재산 상속공제 ' + UI.won(h.financeDeduction) + '원을 반영했습니다. 순금융재산이 2천만 원 이하면 전액, 넘으면 20%(최대 2억 원)까지 공제됩니다.');
      } else {
        tips.push('예금·주식 등 순금융재산이 있으면 2천만 원 이하 전액, 2천만 원 초과 시 20%(최대 2억 원)를 금융재산 상속공제로 받을 수 있습니다.');
      }
      tips.push('상속개시 전 10년 이내 상속인에게 증여한 재산은 상속세 과세가액에 합산됩니다. 10년이 지나면 합산에서 빠지므로 증여 시점을 함께 따져보세요.');
      tips.push('신고·납부 기한은 상속개시일이 속하는 달의 말일부터 6개월(외국 주소는 9개월)입니다. 기한 안에 신고하면 산출세액의 3%를 신고세액공제로 뺍니다.');
    }

    list.innerHTML = tips.map(function (t) {
      return '<li>' + UI.escape(t) + '</li>';
    }).join('');
  }

  /* ---------- 화면 렌더 ---------- */
  function render() {
    var mode = currentMode();
    var giftPanel = $('panel-gift');
    var inhPanel = $('panel-inherit');
    if (giftPanel) giftPanel.hidden = mode !== 'gift';
    if (inhPanel) inhPanel.hidden = mode !== 'inherit';

    var warnings = [];
    var summaryText = '';
    var isGift = mode === 'gift';

    if (isGift) {
      var g = Calc.giftTaxOf(collectGiftInput());
      lastResult = g;
      warnings = g.warnings;

      UI.text('out-cond', '증여세 · ' + g.relationShort +
        (g.marriageBirth ? ' · 혼인·출산 공제' : '') +
        (g.generationSkip ? ' · 세대생략 할증 ' + g.surchargeRatePct + '%' : ''));

      UI.text('detail-title', '증여세 계산 상세 내역');
      UI.text('detail-caption', '증여세 계산 상세 (2026년 12월 기준 상속세 및 증여세법)');
      UI.text('detail-note', '증여세 신고·납부 기한은 증여받은 날이 속하는 달의 말일부터 3개월입니다. 기한 안에 신고해야 신고세액공제 3%를 받을 수 있습니다.');

      if (!g.valid) {
        UI.text('out-hero-label', '최종 납부할 증여세');
        UI.text('out-hero', '—');
        UI.text('out-hero-sub', '증여재산가액을 입력하면 증여세를 계산합니다.');
        UI.text('out-ded-label', '공제 합계');
        UI.text('out-ded-total', '—');
        UI.text('out-ded-sub', '증여재산공제 한도 ' + UI.won(g.deductionLimit) + '원');
        UI.text('out-taxbase-label', '과세표준');
        UI.text('out-taxbase', '—');
        UI.text('out-taxbase-sub', '증여세 과세가액 − 공제');
        UI.text('out-rate-label', '적용세율');
        UI.text('out-rate', '—');
        UI.text('out-rate-sub', '1억 원 이하 10% ~ 30억 원 초과 50%');
        UI.text('out-credit-label', '신고세액공제 (3%)');
        UI.text('out-credit', '—');
        UI.text('out-credit-sub', '기한 내 신고 시 산출세액의 3%');
        UI.text('out-rule', '증여재산가액을 입력하면 공제 한도와 누진세율로 증여세를 계산합니다.');
        summaryText = '증여재산가액을 입력하면 증여세와 절세 포인트를 함께 계산합니다. 결과는 2026년 12월 기준 참고값입니다.';
      } else {
        UI.text('out-hero-label', '최종 납부할 증여세');
        UI.text('out-hero', UI.won(g.finalTax) + '원');
        UI.text('out-hero-sub', '증여재산 ' + UI.won(g.totalGift) + '원 · 공제 ' +
          UI.won(g.deduction + g.marriageBirthDeduction) + '원 · 과세표준 ' + UI.won(g.taxBase) + '원');

        UI.text('out-ded-label', '공제 합계');
        UI.text('out-ded-total', UI.won(g.deduction + g.marriageBirthDeduction) + '원');
        UI.text('out-ded-sub', '증여재산공제 ' + UI.won(g.deduction) +
          (g.marriageBirthDeduction > 0 ? ' · 혼인·출산 ' + UI.won(g.marriageBirthDeduction) : '') +
          ' (한도 ' + UI.won(g.deductionLimit) + '원)');

        UI.text('out-taxbase-label', '과세표준');
        UI.text('out-taxbase', UI.won(g.taxBase) + '원');
        UI.text('out-taxbase-sub', '증여세 과세가액 ' + UI.won(g.totalGift) + '원 − 공제 ' +
          UI.won(g.deduction + g.marriageBirthDeduction) + '원');

        UI.text('out-rate-label', '적용세율');
        UI.text('out-rate', UI.pct(g.bracket.ratePct, 0));
        UI.text('out-rate-sub', g.bracket.label +
          (g.bracket.deduction > 0 ? ' · 누진공제 ' + UI.won(g.bracket.deduction) + '원' : ' · 누진공제 없음'));

        UI.text('out-credit-label', '신고세액공제 (3%)');
        UI.text('out-credit', '− ' + UI.won(g.filingCredit) + '원');
        UI.text('out-credit-sub', '기한 내 신고 시 ' + UI.won(g.taxBeforeCredit - g.priorPaidCredit) + '원의 3%');

        var rule = '증여재산 ' + UI.won(g.totalGift) + '원에서 ' + g.relationLabel + ' 공제 ' +
          UI.won(g.deduction) + '원' +
          (g.marriageBirthDeduction > 0 ? '과 혼인·출산 공제 ' + UI.won(g.marriageBirthDeduction) + '원' : '') +
          '을 빼면 과세표준은 ' + UI.won(g.taxBase) + '원입니다. ' + g.bracket.label +
          (g.bracket.deduction > 0 ? '(누진공제 ' + UI.won(g.bracket.deduction) + '원)' : '') +
          '으로 산출세액은 ' + UI.won(g.computedTax) + '원';
        if (g.surcharge > 0) rule += ', 세대생략 할증 ' + UI.won(g.surcharge) + '원(' + g.surchargeRatePct + '%)';
        if (g.priorPaidCredit > 0) rule += ', 기납부세액 ' + UI.won(g.priorPaidCredit) + '원 차감';
        rule += '이고 신고세액공제 3%(' + UI.won(g.filingCredit) + '원)를 빼면 최종 납부세액은 ' +
          UI.won(g.finalTax) + '원입니다.';
        UI.text('out-rule', rule);

        summaryText = '증여재산 ' + UI.won(g.totalGift) + '원(' + g.relationLabel +
          (g.marriageBirth ? ' · 혼인·출산 공제' : '') + (g.generationSkip ? ' · 세대생략 할증' : '') +
          ') 기준으로 증여재산공제 ' + UI.won(g.deduction) + '원' +
          (g.marriageBirthDeduction > 0 ? ', 혼인·출산 공제 ' + UI.won(g.marriageBirthDeduction) + '원' : '') +
          '을 빼고 과세표준 ' + UI.won(g.taxBase) + '원에 세율 ' + UI.pct(g.bracket.ratePct, 0) + '를 적용해 산출세액 ' +
          UI.won(g.computedTax) + '원' + (g.surcharge > 0 ? ' + 세대생략 할증 ' + UI.won(g.surcharge) + '원' : '') +
          ', 신고세액공제 3% ' + UI.won(g.filingCredit) + '원을 빼면 최종 납부세액은 ' + UI.won(g.finalTax) +
          '원입니다. 2026년 12월 기준 세법으로 계산한 참고값입니다.';

        lastSummary =
          '[세후지갑 증여세 계산기]\n' +
          '조건: 증여재산 ' + UI.won(g.amount) + '원 · ' + g.relationLabel +
          ' · 10년 이내 기증여 ' + UI.won(g.priorAmount) + '원' +
          (g.marriageBirth ? ' · 혼인·출산 공제' : '') + (g.generationSkip ? ' · 세대생략 할증' : '') + '\n' +
          '· 증여세 과세가액: ' + UI.won(g.totalGift) + '원\n' +
          '· 증여재산공제: ' + UI.won(g.deduction) + '원 (한도 ' + UI.won(g.deductionLimit) + '원)' +
          (g.marriageBirthDeduction > 0 ? '\n· 혼인·출산 증여재산공제: ' + UI.won(g.marriageBirthDeduction) + '원' : '') + '\n' +
          '· 과세표준: ' + UI.won(g.taxBase) + '원\n' +
          '· 적용세율: ' + UI.pct(g.bracket.ratePct, 0) + ' (' + g.bracket.label + ')\n' +
          '· 산출세액: ' + UI.won(g.computedTax) + '원\n' +
          (g.surcharge > 0 ? '· 세대생략 할증(' + g.surchargeRatePct + '%): + ' + UI.won(g.surcharge) + '원\n' : '') +
          (g.priorPaidCredit > 0 ? '· 기납부세액 공제: − ' + UI.won(g.priorPaidCredit) + '원\n' : '') +
          '· 신고세액공제(3%): − ' + UI.won(g.filingCredit) + '원\n' +
          '· 최종 납부세액: ' + UI.won(g.finalTax) + '원';

        var giftCardRows = [
          { label: '증여재산공제' + (g.marriageBirthDeduction > 0 ? ' + 혼인·출산' : ''), value: UI.won(g.deduction + g.marriageBirthDeduction) + '원' },
          { label: '과세표준', value: UI.won(g.taxBase) + '원' },
          { label: '산출세액' + (g.surcharge > 0 ? ' + 세대생략 할증(' + g.surchargeRatePct + '%)' : ''),
            value: UI.won(g.taxBeforeCredit) + '원' }
        ];
        if (g.priorPaidCredit > 0) giftCardRows.push({ label: '기납부세액 차감', value: '− ' + UI.won(g.priorPaidCredit) + '원' });
        giftCardRows.push({ label: '신고세액공제 (3%)', value: '− ' + UI.won(g.filingCredit) + '원' });
        giftCardRows.push({ label: '최종 납부세액', value: UI.won(g.finalTax) + '원' });

        lastCard = {
          title: '증여세',
          subtitle: '증여재산 ' + UI.won(g.totalGift) + '원 · ' + g.relationShort +
            (g.marriageBirth ? ' · 혼인·출산 공제' : '') + (g.generationSkip ? ' · 세대생략 할증' : ''),
          headline: {
            label: '최종 납부할 증여세',
            value: UI.won(g.finalTax) + '원',
            sub: '과세표준 ' + UI.won(g.taxBase) + '원 · 세율 ' + UI.pct(g.bracket.ratePct, 0)
          },
          rows: giftCardRows,
          notes: [
            '2026년 12월 기준 상속세 및 증여세법(시행 2026. 1. 2.)으로 계산한 참고용 추정치입니다.',
            '재산 평가액과 공제 요건, 신고 기한에 따라 실제 세액은 달라질 수 있습니다.'
          ],
          dateLabel: (SHARE ? SHARE.koToday() : '')
        };
      }
      renderGiftDetail(g);
      renderTips('gift', g);
    } else {
      var h = Calc.inheritanceTaxOf(collectInheritInput());
      lastResult = h;
      warnings = h.warnings;

      UI.text('out-cond', '상속세 · ' + (h.hasSpouse ? '배우자 있음' : '배우자 없음') +
        ' · 자녀 ' + h.childCountText + (h.basicMode === 'lump' ? ' · 일괄공제' : ' · 기초·인적공제'));

      UI.text('detail-title', '상속세 계산 상세 내역');
      UI.text('detail-caption', '상속세 계산 상세 (2026년 12월 기준 상속세 및 증여세법)');
      UI.text('detail-note', '상속세 신고·납부 기한은 상속개시일이 속하는 달의 말일부터 6개월(외국 주소는 9개월)입니다. 기한 안에 신고해야 신고세액공제 3%를 받을 수 있습니다.');

      if (!h.valid) {
        UI.text('out-hero-label', '최종 납부할 상속세');
        UI.text('out-hero', '—');
        UI.text('out-hero-sub', '상속재산가액을 입력하면 상속세를 계산합니다.');
        UI.text('out-ded-label', '상속공제 합계');
        UI.text('out-ded-total', '—');
        UI.text('out-ded-sub', '일괄공제 5억 · 배우자 5~30억 · 금융재산 최대 2억');
        UI.text('out-taxbase-label', '과세표준');
        UI.text('out-taxbase', '—');
        UI.text('out-taxbase-sub', '상속세 과세가액 − 상속공제');
        UI.text('out-rate-label', '적용세율');
        UI.text('out-rate', '—');
        UI.text('out-rate-sub', '1억 원 이하 10% ~ 30억 원 초과 50%');
        UI.text('out-credit-label', '신고세액공제 (3%)');
        UI.text('out-credit', '—');
        UI.text('out-credit-sub', '기한 내 신고 시 산출세액의 3%');
        UI.text('out-rule', '상속재산가액을 입력하면 공제를 적용해 상속세를 계산합니다.');
        summaryText = '상속재산가액을 입력하면 상속공제와 누진세율로 상속세를 계산합니다. 결과는 2026년 12월 기준 참고값입니다.';
      } else {
        UI.text('out-hero-label', '최종 납부할 상속세');
        UI.text('out-hero', UI.won(h.finalTax) + '원');
        UI.text('out-hero-sub', '상속세 과세가액 ' + UI.won(h.taxableEstate) + '원 − 상속공제 ' +
          UI.won(h.totalDeduction) + '원 = 과세표준 ' + UI.won(h.taxBase) + '원');

        UI.text('out-ded-label', '상속공제 합계');
        UI.text('out-ded-total', UI.won(h.totalDeduction) + '원');
        UI.text('out-ded-sub', (h.basicMode === 'lump' ? '일괄공제 ' : '기초·인적공제 ') + UI.won(h.basicOrLump) +
          ' · 배우자 ' + UI.won(h.spouseDeduction) + ' · 금융 ' + UI.won(h.financeDeduction));

        UI.text('out-taxbase-label', '과세표준');
        UI.text('out-taxbase', UI.won(h.taxBase) + '원');
        UI.text('out-taxbase-sub', '상속세 과세가액 ' + UI.won(h.taxableEstate) + '원 − 상속공제 ' +
          UI.won(h.totalDeduction) + '원');

        UI.text('out-rate-label', '적용세율');
        UI.text('out-rate', UI.pct(h.bracket.ratePct, 0));
        UI.text('out-rate-sub', h.bracket.label +
          (h.bracket.deduction > 0 ? ' · 누진공제 ' + UI.won(h.bracket.deduction) + '원' : ' · 누진공제 없음'));

        UI.text('out-credit-label', '신고세액공제 (3%)');
        UI.text('out-credit', '− ' + UI.won(h.filingCredit) + '원');
        UI.text('out-credit-sub', '기한 내 신고 시 산출세액의 3%');

        var rule2 = '상속재산 ' + UI.won(h.estate) + '원에서 공과금·채무 ' + UI.won(h.debt) + '원과 장례비용 ' +
          UI.won(h.funeralDeduction) + '원을 빼면 상속세 과세가액은 ' + UI.won(h.taxableEstate) + '원입니다. ' +
          (h.basicMode === 'lump' ? '일괄공제 5억 원' : '기초·인적공제 ' + UI.won(h.basicOrLump) + '원') +
          (h.hasSpouse ? '과 배우자 상속공제 ' + UI.won(h.spouseDeduction) + '원' : '') +
          (h.financeDeduction > 0 ? ', 금융재산 상속공제 ' + UI.won(h.financeDeduction) + '원' : '') +
          '을 더한 상속공제 ' + UI.won(h.totalDeduction) + '원을 빼면 과세표준은 ' + UI.won(h.taxBase) + '원입니다. ' +
          h.bracket.label + (h.bracket.deduction > 0 ? '(누진공제 ' + UI.won(h.bracket.deduction) + '원)' : '') +
          '으로 산출세액 ' + UI.won(h.computedTax) + '원에서 신고세액공제 3%(' + UI.won(h.filingCredit) +
          '원)를 빼면 최종 납부세액은 ' + UI.won(h.finalTax) + '원입니다.';
        UI.text('out-rule', rule2);

        summaryText = '상속재산 ' + UI.won(h.estate) + '원(' + (h.hasSpouse ? '배우자 있음' : '배우자 없음') +
          ' · 자녀 ' + h.childCountText + ') 기준으로 공과금·채무·장례비용을 빼고 ' +
          (h.basicMode === 'lump' ? '일괄공제 5억 원' : '기초·인적공제 ' + UI.won(h.basicOrLump) + '원') +
          (h.hasSpouse ? ' + 배우자 상속공제 ' + UI.won(h.spouseDeduction) + '원' : '') +
          (h.financeDeduction > 0 ? ' + 금융재산 상속공제 ' + UI.won(h.financeDeduction) + '원' : '') +
          '을 적용해 과세표준 ' + UI.won(h.taxBase) + '원, 산출세액 ' + UI.won(h.computedTax) +
          '원, 신고세액공제 3% ' + UI.won(h.filingCredit) + '원을 뺀 최종 납부세액은 ' + UI.won(h.finalTax) +
          '원입니다. 2026년 12월 기준 세법으로 계산한 참고값입니다.';

        lastSummary =
          '[세후지갑 상속세 계산기]\n' +
          '조건: 상속재산 ' + UI.won(h.estate) + '원 · 채무·공과금 ' + UI.won(h.debt) + '원 · 장례비 ' +
          UI.won(h.funeralDeduction) + '원 · ' + (h.hasSpouse ? '배우자 있음' : '배우자 없음') +
          ' · 자녀 ' + h.childCountText + '\n' +
          '· 상속세 과세가액: ' + UI.won(h.taxableEstate) + '원\n' +
          '· 상속공제: ' + UI.won(h.totalDeduction) + '원 (' +
          (h.basicMode === 'lump' ? '일괄공제 ' : '기초·인적공제 ') + UI.won(h.basicOrLump) +
          (h.hasSpouse ? ' + 배우자 ' + UI.won(h.spouseDeduction) : '') +
          (h.financeDeduction > 0 ? ' + 금융 ' + UI.won(h.financeDeduction) : '') + ')\n' +
          '· 과세표준: ' + UI.won(h.taxBase) + '원\n' +
          '· 적용세율: ' + UI.pct(h.bracket.ratePct, 0) + ' (' + h.bracket.label + ')\n' +
          '· 산출세액: ' + UI.won(h.computedTax) + '원\n' +
          '· 신고세액공제(3%): − ' + UI.won(h.filingCredit) + '원\n' +
          '· 최종 납부세액: ' + UI.won(h.finalTax) + '원';

        lastCard = {
          title: '상속세',
          subtitle: '상속재산 ' + UI.won(h.estate) + '원 · ' + (h.hasSpouse ? '배우자 있음' : '배우자 없음') +
            ' · 자녀 ' + h.childCountText,
          headline: {
            label: '최종 납부할 상속세',
            value: UI.won(h.finalTax) + '원',
            sub: '과세표준 ' + UI.won(h.taxBase) + '원 · 세율 ' + UI.pct(h.bracket.ratePct, 0)
          },
          rows: [
            { label: '상속세 과세가액', value: UI.won(h.taxableEstate) + '원' },
            { label: '상속공제 합계', value: UI.won(h.totalDeduction) + '원' },
            { label: '과세표준', value: UI.won(h.taxBase) + '원' },
            { label: '산출세액', value: UI.won(h.computedTax) + '원' },
            { label: '신고세액공제 (3%)', value: '− ' + UI.won(h.filingCredit) + '원' }
          ],
          notes: [
            '2026년 12월 기준 상속세 및 증여세법(시행 2026. 1. 2.)으로 계산한 참고용 추정치입니다.',
            '사전증여 합산·가업상속공제·동거주택 상속공제 등은 반영하지 않았습니다.'
          ],
          dateLabel: (SHARE ? SHARE.koToday() : '')
        };
      }
      renderInheritDetail(h);
      renderTips('inherit', h);
    }

    /* 경고·안내 */
    var box = $('ge-warning');
    if (box) {
      if (warnings.length) {
        box.hidden = false;
        box.innerHTML = warnings.map(function (t) {
          return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>';
        }).join('');
      } else {
        box.hidden = true;
        box.innerHTML = '';
      }
    }

    UI.text('ge-summary', summaryText);

    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('ge-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    UI.bindNumberInput($('gift-amount'), render);
    UI.bindNumberInput($('gift-prior'), render);
    UI.bindNumberInput($('gift-prior-paid'), render);
    UI.bindNumberInput($('inh-estate'), render);
    UI.bindNumberInput($('inh-debt'), render);
    UI.bindNumberInput($('inh-funeral'), render);
    UI.bindNumberInput($('inh-finance'), render);
    UI.bindNumberInput($('inh-spouse-amount'), render);
    UI.bindNumberInput($('inh-minor-years'), render);

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'gift.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-gift-' + SHARE.stamp() + '.png'; },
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
