/* =========================================================
   대출 중도상환수수료 · 갈아타기 실익 계산기 (prepayment-fee.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.prepaymentFeeCalc 하나로만 합니다.
   입력값 → 면제 한도 반영 중도상환수수료(3년 일할 계산),
   갈아타기/조기상환 남은 기간 절감 이자, 순이익, 손익분기 개월,
   면제 한도별 수수료 비교, 결과 카드·공유.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastInput = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentMode() {
    return isChecked('pf-mode-prepay') ? 'prepay' : 'switch';
  }

  function currentMethod() {
    if (isChecked('pf-m-equal-principal')) return 'equalPrincipal';
    if (isChecked('pf-m-interest-only')) return 'interestOnly';
    return 'equalPayment';
  }

  function readInput() {
    return {
      mode: currentMode(),
      balance: val('pf-balance'),
      repayAmount: val('pf-repay'),
      originalPrincipal: val('pf-orig'),
      elapsedMonths: val('pf-elapsed'),
      remainingMonths: val('pf-months'),
      method: currentMethod(),
      feeRatePct: val('pf-rate'),
      exemptRatePct: val('pf-exempt'),
      oldRatePct: val('pf-old-rate'),
      newRatePct: val('pf-new-rate'),
      extraCost: val('pf-extra')
    };
  }

  function contextParams() {
    return {
      mode: currentMode(),
      balance: String(val('pf-balance')),
      repay: String(val('pf-repay')),
      orig: String(val('pf-orig')),
      elapsed: String(val('pf-elapsed')),
      months: String(val('pf-months')),
      rate: String(val('pf-rate')),
      exempt: String(val('pf-exempt')),
      oldRate: String(val('pf-old-rate')),
      newRate: String(val('pf-new-rate')),
      method: currentMethod(),
      extra: String(val('pf-extra'))
    };
  }

  var METHOD_KEYS = ['equalPayment', 'equalPrincipal', 'interestOnly'];
  var METHOD_RADIOS = ['pf-m-equal-payment', 'pf-m-equal-principal', 'pf-m-interest-only'];
  var MODE_RADIOS = ['pf-mode-switch', 'pf-mode-prepay'];

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  var AMOUNT_KEYS = [['balance', 'pf-balance'], ['repay', 'pf-repay'], ['orig', 'pf-orig'], ['extra', 'pf-extra']];
  var MONTH_KEYS = [['elapsed', 'pf-elapsed'], ['months', 'pf-months']];
  var DECIMAL_KEYS = [['rate', 'pf-rate', 10], ['exempt', 'pf-exempt', 100], ['oldRate', 'pf-old-rate', 30], ['newRate', 'pf-new-rate', 30]];

  function applyParams(q) {
    var applied = false;
    if (q.mode === 'switch' || q.mode === 'prepay') {
      checkOnly(MODE_RADIOS, q.mode === 'prepay' ? 'pf-mode-prepay' : 'pf-mode-switch');
      applied = true;
    }
    for (var i = 0; i < AMOUNT_KEYS.length; i++) {
      var akey = AMOUNT_KEYS[i][0], aid = AMOUNT_KEYS[i][1];
      if (q[akey] != null && q[akey] !== '') {
        var v = UI.parse(q[akey]);
        if (v >= 0 && $(aid)) { $(aid).value = UI.won(v); applied = true; }
      }
    }
    for (var j = 0; j < MONTH_KEYS.length; j++) {
      var mkey = MONTH_KEYS[j][0], mid = MONTH_KEYS[j][1];
      if (q[mkey] != null && q[mkey] !== '') {
        var mv = Math.round(UI.parse(q[mkey]));
        if (mv >= 0 && mv <= 600 && $(mid)) { $(mid).value = String(mv); applied = true; }
      }
    }
    for (var k = 0; k < DECIMAL_KEYS.length; k++) {
      var dkey = DECIMAL_KEYS[k][0], did = DECIMAL_KEYS[k][1], dmax = DECIMAL_KEYS[k][2];
      if (q[dkey] != null && q[dkey] !== '') {
        var dv = UI.parse(q[dkey]);
        if (dv >= 0 && dv <= dmax && $(did)) { $(did).value = String(dv); applied = true; }
      }
    }
    if (q.method != null && METHOD_KEYS.indexOf(String(q.method)) >= 0) {
      checkOnly(METHOD_RADIOS, 'pf-m-' + String(q.method).replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }));
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.mode = last.mode;
      out.balance = String(last.balance);
      out.repay = String(last.repayAmount);
      out.orig = String(last.originalPrincipal);
      out.elapsed = String(last.elapsedMonths);
      out.months = String(last.remainingMonths);
      out.rate = String(last.feeRatePct);
      out.exempt = String(last.exemptRatePct);
      out.oldRate = String(last.oldRatePct);
      out.newRate = String(last.newRatePct);
      out.method = last.method;
      out.monthly = String(last.oldPlan.firstPayment || 0);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 2 : d); }
  function signedWon(n) { return (n < 0 ? '-' : '+') + UI.won(Math.abs(n)) + '원'; }
  function diffWon(n) {
    if (n > 0) return '+' + UI.won(n) + '원 (절감)';
    if (n < 0) return '-' + UI.won(Math.abs(n)) + '원 (증가)';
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

  function setVerdictBadge(r) {
    var el = $('out-pf-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.verdictKey === 'good') el.classList.add('badge--safe');
        else if (r.verdictKey === 'same') el.classList.add('badge--warn');
        else el.classList.add('badge--over');
      }
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function breakEvenText(r) {
    if (!r.valid) return '—';
    if (r.breakEvenMonths === null) return '회수 불가';
    if (r.breakEvenMonths === 0) return '즉시 (0개월)';
    return r.breakEvenMonths + '개월';
  }

  function buildNote(r) {
    var parts = [];
    if (r.mode === 'switch') {
      parts.push('갈아타기 기준으로 대출 잔액 ' + wonText(r.balance) + '을 기존 금리 ' + pctText(r.oldRatePct) + '에서 새 금리 ' + pctText(r.newRatePct) + '로 옮겼을 때 남은 ' + r.remainingMonths + '개월 이자 절감액은 ' + wonText(r.interestSaved) + '입니다.');
    } else {
      parts.push('조기상환 기준으로 대출 잔액 ' + wonText(r.balance) + ' 중 ' + wonText(r.repayAmount) + '을 지금 갚으면 남은 ' + r.remainingMonths + '개월 이자 절감액은 ' + wonText(r.interestSaved) + '입니다.');
    }
    if (r.remainingDays <= 0) {
      parts.push('대출 실행 ' + r.elapsedMonths + '개월로 3년(1,095일) 부과기간이 지나 중도상환수수료는 0원입니다.');
    } else if (r.feeRatePct <= 0) {
      parts.push('수수료율이 0%라 중도상환수수료는 0원입니다.');
    } else {
      parts.push('중도상환수수료는 (상환금액 ' + wonText(r.repayAmount) + ' − 면제 ' + wonText(r.exemptAmount) + ') × ' + pctText(r.feeRatePct) +
        ' × 잔존 ' + r.remainingDays + '일 ÷ ' + r.feePeriodDays + '일 = ' + wonText(r.fee) + '입니다.' +
        (r.exemptAmount > 0 ? ' 연 면제 한도 ' + r.exemptRatePct + '%(' + wonText(r.exemptionLimit) + ')를 적용해 수수료 ' + wonText(r.exemptedFee) + '을 아꼈습니다.' : ''));
    }
    parts.push(r.mode === 'switch'
      ? '같은 잔액·남은 기간으로 다시 계산한 월 상환액은 ' + wonText(r.oldPlan.firstPayment) + ' → ' + wonText(r.newPlan.firstPayment) + '로 ' + diffWon(r.monthlyDiffFirst) + '입니다.'
      : '상환 뒤 같은 기간·같은 방식으로 다시 계산한 월 상환액은 ' + wonText(r.oldPlan.firstPayment) + ' → ' + wonText(r.newPlan.firstPayment) + '로 ' + diffWon(r.monthlyDiffFirst) + ' 줄어듭니다.');
    if (r.extraCost > 0) parts.push('기타 비용 ' + wonText(r.extraCost) + '을 더해 초기 비용은 ' + wonText(r.upfrontCost) + '입니다.');
    if (r.verdictKey === 'good') {
      parts.push('순이익 ' + signedWon(r.netSavings) + '으로 ' + r.modeLabel + '이 유리합니다. 초기 비용은 ' + (r.breakEvenMonths === 0 ? '즉시 회수됩니다.' : r.breakEvenMonths + '개월째에 회수됩니다.'));
    } else if (r.verdictKey === 'same') {
      parts.push('순이익이 0원으로 이득과 비용이 같습니다.');
    } else if (r.interestSaved <= 0) {
      parts.push('절감되는 이자가 없어 ' + r.modeLabel + '으로 얻는 이득이 없습니다.');
    } else {
      parts.push('초기 비용이 이자 절감액보다 커서 남은 기간 안에 비용을 회수하지 못합니다. 지금은 유지하는 편이 낫습니다.');
    }
    return parts.join(' ');
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.modeLabel + ' · 잔액 ' + wonText(r.balance) +
      (r.mode === 'prepay' ? ' · 상환 ' + wonText(r.repayAmount) : '') +
      ' · 기존 ' + pctText(r.oldRatePct) + (r.mode === 'switch' ? ' → 새 ' + pctText(r.newRatePct) : '') +
      ' · 남은 ' + r.remainingMonths + '개월 · ' + r.methodLabel +
      ' · 수수료 ' + pctText(r.feeRatePct) + ' (면제 연 ' + r.exemptRatePct + '%)';

    lastSummary =
      '[세후지갑 대출 중도상환수수료 · 갈아타기 실익]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + r.verdictLabel + ' · 손익분기 ' + breakEvenText(r) + '\n' +
      '· 실제 내는 중도상환수수료: ' + wonText(r.fee) + ' (면제 ' + wonText(r.exemptedFee) + ')\n' +
      '· 남은 기간 절감 이자: ' + wonText(r.interestSaved) + '\n' +
      '· 초기 비용 합계: ' + wonText(r.upfrontCost) + ' (수수료 ' + wonText(r.fee) + ' + 기타 ' + wonText(r.extraCost) + ')\n' +
      '· 순이익: ' + signedWon(r.netSavings) + '\n' +
      '· 월 상환액 차이(첫 달): ' + diffWon(r.monthlyDiffFirst);

    lastCard = {
      title: '대출 중도상환수수료 · 갈아타기 실익',
      subtitle: cond,
      headline: {
        label: '순이익 (절감 이자 − 비용)',
        value: signedWon(r.netSavings),
        sub: r.verdictLabel + ' · 손익분기 ' + breakEvenText(r) + ' · 중도상환수수료 ' + wonText(r.fee)
      },
      rows: [
        { label: '실제 내는 중도상환수수료', value: wonText(r.fee) },
        { label: '면제된 수수료 (연 ' + r.exemptRatePct + '%)', value: wonText(r.exemptedFee) },
        { label: '남은 기간 절감 이자', value: wonText(r.interestSaved) },
        { label: '초기 비용 합계', value: wonText(r.upfrontCost) },
        { label: '순이익', value: signedWon(r.netSavings) },
        { label: '손익분기 회수 개월', value: breakEvenText(r) },
        { label: '월 상환액 차이 (첫 달)', value: diffWon(r.monthlyDiffFirst) }
      ],
      notes: [
        '중도상환수수료는 금소법상 최대 3년(1,095일) 부과기간 중 잔존일수 비례로 계산했습니다.',
        '면제 한도는 최초 대출원금 × 연 면제율(주요 시중은행 주담대 연 10% 관행)로 계산했습니다. 실제 수수료는 약정서와 거래 은행 고지액을 확인하세요.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 표 ---------- */
  function feeBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var out = [];
    out.push(row('중도상환(상환) 금액', wonText(r.repayAmount), r.mode === 'switch' ? '대출 잔액 전액' : (r.repayAmount >= r.balance ? '대출 잔액 전액' : '대출 잔액 중 일부')));
    out.push(row('최초 대출금액 · 연 면제 한도', wonText(r.originalPrincipal) + ' · ' + pctText(r.exemptRatePct, 1), '면제 한도 ' + wonText(r.exemptionLimit) + ' (최초 대출원금 × 연 면제율)'));
    out.push(row('면제 금액', wonText(r.exemptAmount), 'min(상환금액, 연 면제 한도)'));
    out.push(row('수수료 부과 대상 금액', wonText(r.feeBase), '상환금액 − 면제 금액'));
    out.push(row('수수료율', pctText(r.feeRatePct), '약정서에 적힌 중도상환수수료율'));
    out.push(row('대출 실행 후 경과 · 부과기간', r.elapsedDays + '일 / ' + r.feePeriodDays + '일', r.elapsedMonths + '개월 경과 · 부과기간은 대출기간과 3년(1,095일) 중 짧은 쪽'));
    out.push(row('잔존일수 (부과 비율)', r.remainingDays + '일 (' + pctText(r.remainingRatioPct, 1) + ')', r.remainingDays > 0 ? '부과기간 − 경과일수' : '3년 경과로 부과기간 종료'));
    out.push(row('면제 전 수수료', wonText(r.feeBeforeExempt), '상환금액 × 수수료율 × 잔존일수 ÷ 부과기간'));
    out.push(row('실제 내는 중도상환수수료', wonText(r.fee), '(상환금액 − 면제 금액) × 수수료율 × 잔존일수 ÷ 부과기간', 'is-highlight'));
    out.push(row('면제된 수수료', wonText(r.exemptedFee), '면제 전 수수료 − 실제 수수료'));
    return out.join('');
  }

  function compareBodyHtml(r) {
    var o = r.oldPlan, n = r.newPlan;
    function row(label, a, b, diff) {
      return '<tr><td>' + UI.escape(label) + '</td><td>' + UI.escape(a) + '</td><td>' + UI.escape(b) + '</td><td>' + UI.escape(diff == null ? '—' : diff) + '</td></tr>';
    }
    var out = [];
    if (r.mode === 'switch') {
      out.push(row('금리 (연)', pctText(r.oldRatePct), pctText(r.newRatePct), r.rateDiffPct === 0 ? '—' : (r.rateDiffPct > 0 ? '-' : '+') + pctText(Math.abs(r.rateDiffPct)) + 'p'));
    } else {
      out.push(row('금리 (연)', pctText(r.oldRatePct), pctText(r.oldRatePct), '—'));
      out.push(row('대출 원금', wonText(r.balance), wonText(Math.max(0, r.balance - r.repayAmount)), (r.repayAmount > 0 ? '-' : '') + UI.won(r.repayAmount) + '원'));
    }
    out.push(row('상환 방식', r.methodLabel, r.methodLabel, '—'));
    out.push(row('월 상환액 (첫 달)', wonText(o.firstPayment), wonText(n.firstPayment), diffWon(r.monthlyDiffFirst)));
    out.push(row('월 평균 상환액', wonText(o.avgPayment), wonText(n.avgPayment), diffWon(r.monthlyDiffAvg)));
    out.push(row('마지막 달 상환액', wonText(o.lastPayment), wonText(n.lastPayment), diffWon(r.monthlyDiffLast)));
    out.push(row(r.mode === 'prepay' ? '총 상환액 (상환금액 + 남은 기간 상환액)' : '총 상환액 (남은 기간)', wonText(o.totalPayment), wonText(n.totalPayment), diffWon(r.totalPaymentSaved)));
    out.push(row('총 잔여 이자', wonText(o.totalInterest), wonText(n.totalInterest), diffWon(r.interestSaved)));
    out.push(row('남은 기간', r.remainingMonths + '개월 (' + (Math.round(r.remainingMonths / 12 * 10) / 10) + '년)', r.remainingMonths + '개월', '—'));
    return out.join('');
  }

  function breakEvenBodyHtml(r) {
    if (!r.cumulativeRows.length) return '';
    var wanted = [1, 3, 6, 12, 24, 36, 48, 60, 84, 120, r.remainingMonths];
    if (r.breakEvenMonths !== null && r.breakEvenMonths > 0) wanted.push(r.breakEvenMonths);
    var picked = [];
    for (var i = 0; i < wanted.length; i++) {
      var m = wanted[i];
      if (m >= 1 && m <= r.remainingMonths && picked.indexOf(m) < 0) picked.push(m);
    }
    picked.sort(function (a, b) { return a - b; });
    var html = [];
    for (var k = 0; k < picked.length; k++) {
      var m2 = picked[k];
      var c = r.cumulativeRows[m2 - 1];
      var remain = r.upfrontCost - c.cumulative;
      var cls = m2 === r.breakEvenMonths ? ' class="is-highlight"' : '';
      html.push('<tr' + cls + '><td>' + m2 + '개월</td><td>' + UI.escape(wonText(c.saved)) + '</td><td>' + UI.escape(wonText(c.cumulative)) +
        '</td><td>' + (remain > 0 ? UI.escape(wonText(remain) + ' 남음') : '<strong>회수 완료 (' + UI.escape(signedWon(-remain)) + ')</strong>') + '</td></tr>');
    }
    return html.join('');
  }

  function exemptBodyHtml(r) {
    if (!r.exemptOptions.length) return '';
    var html = [];
    for (var i = 0; i < r.exemptOptions.length; i++) {
      var o = r.exemptOptions[i];
      var cls = o.selected ? ' class="is-highlight"' : '';
      html.push('<tr' + cls + '><td>연 ' + o.ratePct + '%' + (o.selected ? ' (선택)' : '') + '</td><td>' + UI.escape(wonText(o.limit)) + '</td><td>' + UI.escape(wonText(o.exemptAmount)) +
        '</td><td>' + UI.escape(wonText(o.fee)) + '</td><td>' + UI.escape(signedWon(o.netSavings)) + '</td></tr>');
    }
    return html.join('');
  }

  function applyModeUi(r) {
    var mode = currentMode();
    var repayField = $('pf-repay-field');
    var newRateField = $('pf-newrate-field');
    var extraField = $('pf-extra-field');
    if (repayField) repayField.hidden = mode !== 'prepay';
    if (newRateField) newRateField.hidden = mode !== 'switch';
    if (extraField) extraField.hidden = mode !== 'switch';
    var note = $('pf-compare-caption');
    if (note) {
      note.textContent = mode === 'prepay'
        ? '조기상환은 같은 금리·같은 남은 기간에서 상환금액만큼 원금을 줄여 다시 계산했습니다. 일부 상환 시 월 상환액이 줄어드는 방식입니다.'
        : '갈아타기는 같은 잔액·같은 남은 기간·같은 상환 방식으로 기존 금리와 새 금리를 각각 다시 계산했습니다.';
    }
    return r;
  }

  function render() {
    var input = readInput();
    var r = Calc.prepaymentFeeCalc(input);
    last = r;
    lastInput = input;

    applyModeUi(r);
    setVerdictBadge(r);

    if (!r.valid) {
      UI.text('out-pf-hero-label', '순이익 (절감 이자 − 비용)');
      UI.text('out-pf-hero', '—');
      UI.text('out-pf-hero-sub', '대출 잔액과 남은 기간을 입력하면 중도상환수수료와 남은 기간 절감 이자, 손익분기를 계산합니다.');
      ['out-pf-fee', 'out-pf-exempted', 'out-pf-saved', 'out-pf-net', 'out-pf-be', 'out-pf-monthly-diff', 'out-pf-avg-diff', 'out-pf-ratio'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('pf-fee-body', '');
      UI.html('pf-compare-body', '');
      UI.html('pf-be-body', '');
      UI.html('pf-exempt-body', '');
      UI.text('pf-note', '대출 잔액·남은 기간·수수료율·면제 한도를 넣으면 실제 내는 중도상환수수료와 남은 기간 절감 이자, 순이익과 손익분기 개월을 바로 보여줍니다.');
      listWarnings('pf-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-pf-hero-label', '순이익 (절감 이자 − 비용)');
    UI.text('out-pf-hero', signedWon(r.netSavings));
    UI.text('out-pf-hero-sub', r.verdictLabel + ' · 손익분기 ' + breakEvenText(r) + ' · 중도상환수수료 ' + wonText(r.fee) + ' · 남은 기간 절감 이자 ' + wonText(r.interestSaved));
    UI.text('out-pf-fee', wonText(r.fee));
    UI.text('out-pf-exempted', wonText(r.exemptedFee));
    UI.text('out-pf-saved', wonText(r.interestSaved));
    UI.text('out-pf-net', signedWon(r.netSavings));
    UI.text('out-pf-be', breakEvenText(r));
    UI.text('out-pf-monthly-diff', diffWon(r.monthlyDiffFirst));
    UI.text('out-pf-avg-diff', diffWon(r.monthlyDiffAvg));
    UI.text('out-pf-ratio', r.remainingDays + '일 · ' + pctText(r.remainingRatioPct, 1));

    UI.html('pf-fee-body', feeBodyHtml(r));
    UI.html('pf-compare-body', compareBodyHtml(r));
    UI.html('pf-be-body', breakEvenBodyHtml(r));
    UI.html('pf-exempt-body', exemptBodyHtml(r));
    UI.text('pf-note', buildNote(r));
    listWarnings('pf-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('pf-form')) return;

    ['pf-balance', 'pf-repay', 'pf-orig', 'pf-extra'].forEach(function (id) { UI.bindNumberInput($(id), render); });
    ['pf-rate', 'pf-exempt', 'pf-old-rate', 'pf-new-rate'].forEach(function (id) { UI.bindDecimalInput($(id), render); });
    ['pf-elapsed', 'pf-months'].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener('input', function () {
          var digits = String(el.value || '').replace(/[^0-9]/g, '').slice(0, 3);
          var next = digits ? String(parseInt(digits, 10)) : '';
          if (next !== el.value) el.value = next;
          render();
        });
      }
    });
    var form = $('pf-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    MODE_RADIOS.concat(METHOD_RADIOS).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'prepayment-fee.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-prepayment-fee-' + SHARE.stamp() + '.png'; },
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
