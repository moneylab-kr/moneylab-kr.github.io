/* =========================================================
   학자금대출 상환 계산기 (student-loan.html)
   ---------------------------------------------------------
   · 취업 후 상환(ICL): Calc.studentLoanIclCalc
     2026년 귀속 상환기준소득 3,037만 원(소득금액 2,056만 원, 교육부 고시 제2026-12호)
     2027년 귀속 3,240만 원(국무조정실 2026.12.11.) — 소득금액 환산 2,229만 원(고시 전 추정)
     의무상환액 = (연간 소득금액 − 상환기준소득) × 상환율(학부 20%·대학원 25%) − 자발적 상환액
     최소부담의무상환액 연 36만 원, 남은 원리금 한도
   · 일반 상환: Calc.studentLoanRepayCalc
     금리 연 1.70%(2026학년도 2학기 고시, 2027학년도 1학기 미고시),
     거치기간 이자만 납부 + 상환기간 원리금균등·원금균등(최장 거치 10년 + 상환 10년)
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function raw(id) { return $(id) ? String($(id).value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastIcl = null;
  var lastRepay = null;
  var lastSummary = '';
  var lastCard = null;

  var ICL_RADIOS = ['sl-year-2027', 'sl-year-2026'];
  var METHOD_RADIOS = ['sl-method-payment', 'sl-method-principal'];

  /* ---------- 입력 읽기 ---------- */
  function readTab() { return isChecked('tab-repay') ? 'repay' : 'icl'; }
  function readYear() { return isChecked('sl-year-2026') ? '2026' : '2027'; }
  function readMethod() { return isChecked('sl-method-principal') ? 'equalPrincipal' : 'equalPayment'; }

  function readIclInput() {
    return {
      year: readYear(),
      grossSalary: val('sl-gross'),
      otherIncome: val('sl-other'),
      grad: isChecked('sl-grad'),
      voluntary: val('sl-voluntary'),
      remaining: val('sl-remaining')
    };
  }

  function readRepayInput() {
    return {
      principal: val('sl-principal'),
      ratePct: val('sl-rate'),
      graceYears: val('sl-grace'),
      repayYears: val('sl-repay-years'),
      method: readMethod()
    };
  }

  function contextParams() {
    return {
      tab: readTab(),
      year: readYear(),
      gross: String(val('sl-gross')),
      other: String(val('sl-other')),
      grad: isChecked('sl-grad') ? '1' : '0',
      voluntary: String(val('sl-voluntary')),
      remaining: raw('sl-remaining').trim() === '' ? '' : String(val('sl-remaining')),
      principal: String(val('sl-principal')),
      rate: String(val('sl-rate')),
      grace: String(val('sl-grace')),
      ryears: String(val('sl-repay-years')),
      method: readMethod()
    };
  }

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  function applyParams(q) {
    var applied = false;
    if (q.tab === 'icl' || q.tab === 'repay') {
      checkOnly(['tab-icl', 'tab-repay'], q.tab === 'repay' ? 'tab-repay' : 'tab-icl');
      applied = true;
    }
    if (q.year === '2026' || q.year === '2027') {
      checkOnly(ICL_RADIOS, q.year === '2026' ? 'sl-year-2026' : 'sl-year-2027');
      applied = true;
    }
    if (q.method === 'equalPayment' || q.method === 'equalPrincipal') {
      checkOnly(METHOD_RADIOS, q.method === 'equalPrincipal' ? 'sl-method-principal' : 'sl-method-payment');
      applied = true;
    }
    var nums = [['gross', 'sl-gross', 0, 1000000000000], ['other', 'sl-other', 0, 1000000000000],
      ['voluntary', 'sl-voluntary', 0, 1000000000000], ['remaining', 'sl-remaining', 0, 1000000000000],
      ['principal', 'sl-principal', 0, 1000000000000], ['grace', 'sl-grace', 0, 10]];
    for (var i = 0; i < nums.length; i++) {
      var k = nums[i][0], id = nums[i][1], lo = nums[i][2], hi = nums[i][3];
      if (q[k] != null && q[k] !== '') {
        var v = UI.parse(q[k]);
        if (isFinite(v) && v >= lo && v <= hi && $(id)) {
          $(id).value = (id === 'sl-grace') ? String(v) : UI.won(v);
          applied = true;
        }
      }
    }
    if (q.rate != null && q.rate !== '') {
      var rv = UI.parse(q.rate);
      if (isFinite(rv) && rv >= 0 && rv <= 20 && $('sl-rate')) { $('sl-rate').value = String(rv); applied = true; }
    }
    if (q.ryears != null && q.ryears !== '') {
      var yv = UI.parse(q.ryears);
      if (isFinite(yv) && yv >= 1 && yv <= 10 && $('sl-repay-years')) { $('sl-repay-years').value = String(yv); applied = true; }
    }
    if (q.grad != null && $('sl-grad')) {
      $('sl-grad').checked = String(q.grad) === '1' || String(q.grad) === 'true';
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (lastIcl && lastIcl.valid) {
      out.salary = String(lastIcl.grossSalary);
      out.otherIncome = String(lastIcl.otherIncome);
    }
    if (lastRepay && lastRepay.valid) {
      out.principal = String(lastRepay.principal);
      out.rate = String(lastRepay.ratePct);
      out.years = String(lastRepay.repayYears);
      out.method = lastRepay.method;
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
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
      if (r && r.valid) {
        if (r.verdictKey === 'safe') el.classList.add('badge--safe');
        else if (r.verdictKey === 'warn') el.classList.add('badge--warn');
        else if (r.verdictKey === 'over') el.classList.add('badge--over');
      }
    }
    el.textContent = (r && r.valid) ? r.verdictLabel : '—';
  }

  /* ---------- 취업 후 상환(ICL) ---------- */
  function iclNote(r) {
    var parts = [];
    parts.push(r.yearLabel + ' 기준 상환기준소득은 총급여 ' + wonText(r.grossThreshold) + '에 해당하는 소득금액 ' + wonText(r.threshold) +
      '이고, 근로소득공제 ' + wonText(r.earnedDeduction) + '을 뺀 연간 소득금액 ' + wonText(r.annualIncome) + '으로 계산했습니다.');
    if (r.over) {
      parts.push('초과금액 ' + wonText(r.excess) + ' × 상환율 ' + r.ratePct + '% = ' + wonText(r.rawAmount) +
        (r.minApplied ? '이지만 최소부담의무상환액 연 36만 원을 적용했습니다.' : '입니다.') +
        (r.voluntary > 0 ? ' 해당 연도 자발적 상환액 ' + wonText(r.voluntary) + '을 빼면 ' + wonText(r.finalAnnual) + '입니다.' : '') +
        ' 국세청 통지 후 7월부터 이듬해 6월까지 매달 ' + wonText(r.monthly) + '씩 원천공제됩니다(의무상환액이 36만 원 미만이면 납부통지서로 납부).');
    } else {
      parts.push('연간 소득금액이 상환기준소득 이하라 의무상환액은 0원입니다. 소득이 기준을 넘지 않으면 원리금 상환은 유예되지만, 이자면제 대상이 아니면 이자는 계속 붙습니다.');
    }
    if (r.year === '2027') {
      parts.push('2026년 귀속 기준(총급여 3,037만 원·소득금액 2,056만 원)으로 같은 소득이면 연 ' + wonText(r.otherFinal) +
        '이어서 ' + wonText(Math.abs(r.changeAmount)) + (r.changeAmount >= 0 ? ' 줄어듭니다.' : ' 늘어납니다.'));
    } else {
      parts.push('2027년 귀속 기준(총급여 3,240만 원·소득금액 환산 2,229만 원)으로 같은 소득이면 연 ' + wonText(r.otherFinal) +
        '이어서 ' + wonText(Math.abs(r.changeAmount)) + (r.changeAmount >= 0 ? ' 늘어납니다.' : ' 줄어듭니다.'));
    }
    return parts.join(' ');
  }

  function iclBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var out = [];
    out.push(row('적용 연도', r.yearLabel, '상환기준소득 총급여 ' + wonText(r.grossThreshold) + (r.thresholdOfficial ? ' (교육부 고시)' : ' (국무조정실 2026.12.11. · 소득금액 환산 추정)')));
    out.push(row('총급여', wonText(r.grossSalary), '세전 연간 근로소득'));
    out.push(row('근로소득공제', wonText(r.earnedDeduction), '소득세법 제47조'));
    out.push(row('근로소득금액', wonText(r.earnedIncome), '총급여 − 근로소득공제'));
    if (r.otherIncome > 0) out.push(row('근로 외 소득금액', wonText(r.otherIncome), '사업·기타·연금·양도소득 등'));
    out.push(row('연간 소득금액', wonText(r.annualIncome), '근로소득금액 + 근로 외 소득금액', 'is-highlight'));
    out.push(row('상환기준소득', wonText(r.threshold), r.yearLabel + ' 기준'));
    out.push(row('초과금액', wonText(r.excess), r.over ? '연간 소득금액 − 상환기준소득' : '기준 이하 → 의무상환 없음'));
    out.push(row('상환율', r.ratePct + '%', r.grad ? '대학원 대출' : '학부 대출'));
    out.push(row('계산 의무상환액', wonText(r.rawAmount), '초과금액 × ' + r.ratePct + '%'));
    out.push(row('최소부담 적용', r.minApplied ? '적용' : '해당 없음', '계산액이 연 36만 원보다 적으면 연 36만 원'));
    if (r.voluntary > 0) out.push(row('자발적 상환액 차감', wonText(r.voluntary), '해당 소득 귀속연도에 한국장학재단에 자발적으로 상환한 금액'));
    if (r.cappedByRemaining) out.push(row('남은 대출원리금 한도', wonText(r.cappedByRemaining ? r.finalAnnual : 0), '남은 원리금을 넘겨 상환하지 않음'));
    out.push(row('연간 의무상환액', wonText(r.finalAnnual), '국세청 통지 금액', 'is-highlight'));
    out.push(row('월 원천공제 (÷12)', wonText(r.monthly), '7월~이듬해 6월 급여에서 12분의 1씩'));
    return out.join('');
  }

  function iclCompareBodyHtml(r) {
    var salaries = [30000000, 32000000, 32400000, 34000000, 35000000, 40000000, 45000000, 50000000];
    var cur = r.grossSalary;
    if (cur > 0 && salaries.indexOf(cur) < 0) { salaries.push(cur); salaries.sort(function (a, b) { return a - b; }); }
    var out = [];
    for (var i = 0; i < salaries.length; i++) {
      var g = salaries[i];
      var a = Calc.studentLoanIclCalc({ year: '2026', grossSalary: g, otherIncome: r.otherIncome, grad: r.grad, voluntary: r.voluntary, remaining: r.remaining });
      var b = Calc.studentLoanIclCalc({ year: '2027', grossSalary: g, otherIncome: r.otherIncome, grad: r.grad, voluntary: r.voluntary, remaining: r.remaining });
      var isCur = g === cur;
      out.push('<tr' + (isCur ? ' class="is-highlight"' : '') + '><td>' + UI.won(g) + '원' + (isCur ? ' (입력)' : '') + '</td><td>' +
        UI.won(a.valid ? a.earnedIncome : 0) + '원</td><td>' + UI.won(a.valid ? a.finalAnnual : 0) + '원</td><td>' +
        UI.won(b.valid ? b.finalAnnual : 0) + '원</td><td>' + UI.won(a.valid ? (a.finalAnnual - b.finalAnnual) : 0) + '원</td></tr>');
    }
    return out.join('');
  }

  function clearIcl() {
    ['out-icl-hero', 'out-icl-hero-sub', 'out-icl-earned', 'out-icl-income', 'out-icl-threshold', 'out-icl-excess',
      'out-icl-monthly', 'out-icl-prev', 'out-icl-diff', 'out-icl-rate'].forEach(function (id) { UI.text(id, '—'); });
    UI.html('icl-calc-body', '');
    UI.html('icl-compare-body', '');
  }

  function renderIcl() {
    var r = Calc.studentLoanIclCalc(readIclInput());
    lastIcl = r;
    setBadge('out-icl-verdict', r);

    if (!r.valid) {
      clearIcl();
      UI.text('out-icl-hero-label', '연간 의무상환액');
      UI.text('icl-note', '총급여(또는 근로 외 소득금액)를 입력하면 2027·2026년 상환기준소득으로 의무상환액을 계산합니다.');
      listWarnings('icl-warning', ['소득이 0원입니다. 총급여를 입력하세요.']);
      return;
    }

    UI.text('out-icl-hero-label', '연간 의무상환액 (' + r.yearLabel + ')');
    UI.text('out-icl-hero', wonText(r.finalAnnual));
    UI.text('out-icl-hero-sub', r.over
      ? '월 원천공제 ' + wonText(r.monthly) + ' · 상환율 ' + r.ratePct + '% · 소득금액 ' + wonText(r.annualIncome)
      : '소득금액 ' + wonText(r.annualIncome) + ' ≤ 상환기준소득 ' + wonText(r.threshold) + ' → 의무상환 없음');
    UI.text('out-icl-earned', wonText(r.earnedIncome));
    UI.text('out-icl-income', wonText(r.annualIncome));
    UI.text('out-icl-threshold', wonText(r.threshold));
    UI.text('out-icl-excess', wonText(r.excess));
    UI.text('out-icl-monthly', wonText(r.monthly));
    UI.text('out-icl-prev', wonText(r.otherFinal));
    UI.text('out-icl-diff', wonText(Math.abs(r.changeAmount)) + (r.year === '2027' ? (r.changeAmount >= 0 ? ' 감소' : ' 증가') : (r.changeAmount >= 0 ? ' 증가' : ' 감소')));
    UI.text('out-icl-rate', r.ratePct + '%');

    UI.html('icl-calc-body', iclBodyHtml(r));
    UI.html('icl-compare-body', iclCompareBodyHtml(r));
    UI.text('icl-note', iclNote(r));
    listWarnings('icl-warning', r.warnings);
  }

  /* ---------- 일반 상환 ---------- */
  function methodLabel(m) { return m === 'equalPrincipal' ? '원금균등분할상환' : '원리금균등분할상환'; }

  function repayNote(r) {
    var parts = [];
    parts.push('대출원금 ' + wonText(r.principal) + ', 연 ' + r.ratePct + '%(' + (r.ratePct === 1.7 ? '2026학년도 2학기 고시 금리' : '입력 금리') +
      '), 거치 ' + r.graceYears + '년 + 상환 ' + r.repayYears + '년(' + r.months + '개월) ' + methodLabel(r.method) + ' 기준입니다.');
    if (r.method === 'equalPrincipal') {
      parts.push('매달 같은 원금 ' + wonText(r.monthly - r.graceMonthlyInterest) + '을 갚는 방식이라 첫 달 ' + wonText(r.firstMonthly) + '에서 마지막 달 ' + wonText(r.lastMonthly) +
        '까지 납입액이 줄어듭니다.');
    } else {
      parts.push('매달 원금과 이자의 합계가 ' + wonText(r.monthly) + '으로 일정합니다.');
    }
    if (r.graceYears > 0) {
      parts.push('거치기간 동안에는 원금은 그대로이고 이자만 매달 ' + wonText(r.graceMonthlyInterest) + '씩 납부합니다.');
    }
    parts.push('중도상환수수료는 없으니 여유가 있을 때 미리 갚으면 그만큼 이자가 줄어듭니다. 2027학년도 1학기 금리는 아직 고시 전이므로 실제 대출·상환 시점의 재단 고시 금리로 바꿔 확인하세요.');
    return parts.join(' ');
  }

  function repayBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var out = [];
    out.push(row('대출원금', wonText(r.principal), '등록금·생활비 대출 잔액'));
    out.push(row('연 금리', r.ratePct + '%', '고정금리 · 2026학년도 2학기 고시 1.70%'));
    out.push(row('거치기간', r.graceYears + '년', '원금은 그대로, 이자만 납부(최장 10년)'));
    out.push(row('상환기간', r.repayYears + '년 (' + r.months + '개월)', '최장 10년 · 거치와 합쳐 최장 20년'));
    out.push(row('상환 방식', methodLabel(r.method), r.method === 'equalPrincipal' ? '원금 균등 + 잔액 이자' : '원금 + 이자 합계 일정'));
    out.push(row('거치기간 월 이자', wonText(r.graceMonthlyInterest), r.graceYears > 0 ? '원금 × 연 ' + r.ratePct + '% ÷ 12 × ' + (r.graceYears * 12) + '개월 = ' + wonText(r.graceInterest) : '거치기간 없음'));
    if (r.method === 'equalPrincipal') {
      out.push(row('첫 달 납입액', wonText(r.firstMonthly), '원금 ' + wonText(r.principal / r.months) + ' + 첫 달 이자 ' + wonText(r.graceMonthlyInterest), 'is-highlight'));
      out.push(row('마지막 달 납입액', wonText(r.lastMonthly), '원금 + 마지막 달 잔액 이자'));
    } else {
      out.push(row('월 납입액', wonText(r.monthly), '원리금균등분할상환', 'is-highlight'));
    }
    out.push(row('상환기간 이자', wonText(r.phaseInterest), r.method === 'equalPrincipal' ? '원금 × 월이율 × (개월 수 + 1) ÷ 2' : '월 납입액 × 개월 수 − 원금'));
    out.push(row('거치기간 이자', wonText(r.graceInterest), r.graceYears + '년'));
    out.push(row('총 이자', wonText(r.totalInterest), '상환기간 + 거치기간 이자', 'is-highlight'));
    out.push(row('총 상환액', wonText(r.totalPay), '원금 + 총 이자', 'is-highlight'));
    return out.join('');
  }

  function repayTermBodyHtml(r) {
    var terms = [5, 6, 8, 10];
    if (terms.indexOf(r.repayYears) < 0) { terms.push(r.repayYears); terms.sort(function (a, b) { return a - b; }); }
    var out = [];
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      var ep = Calc.studentLoanRepayCalc({ principal: r.principal, ratePct: r.ratePct, graceYears: r.graceYears, repayYears: t, method: 'equalPayment' });
      var eq = Calc.studentLoanRepayCalc({ principal: r.principal, ratePct: r.ratePct, graceYears: r.graceYears, repayYears: t, method: 'equalPrincipal' });
      var isCur = t === r.repayYears;
      out.push('<tr' + (isCur ? ' class="is-highlight"' : '') + '><td>' + t + '년' + (isCur ? ' (입력)' : '') + '</td><td>' + UI.won(ep.monthly) +
        '원</td><td>' + UI.won(ep.totalInterest) + '원</td><td>' + UI.won(eq.firstMonthly) + '원 ~ ' + UI.won(eq.lastMonthly) +
        '원</td><td>' + UI.won(eq.totalInterest) + '원</td></tr>');
    }
    return out.join('');
  }

  function clearRepay() {
    ['out-slr-hero', 'out-slr-hero-sub', 'out-slr-first', 'out-slr-last', 'out-slr-interest', 'out-slr-grace',
      'out-slr-total-interest', 'out-slr-total-pay', 'out-slr-grace-monthly', 'out-slr-months'].forEach(function (id) { UI.text(id, '—'); });
    UI.html('slr-calc-body', '');
    UI.html('slr-term-body', '');
  }

  function renderRepay() {
    var r = Calc.studentLoanRepayCalc(readRepayInput());
    lastRepay = r;
    setBadge('out-slr-verdict', r);

    if (!r.valid) {
      clearRepay();
      UI.text('out-slr-hero-label', '월 상환액');
      UI.text('slr-note', '대출원금을 입력하면 거치·상환기간과 금리에 따른 월 상환액과 총이자를 계산합니다.');
      listWarnings('slr-warning', ['대출원금이 0원입니다. 대출 잔액을 입력하세요.']);
      return;
    }

    UI.text('out-slr-hero-label', r.method === 'equalPrincipal' ? '첫 달 납입액' : '월 상환액');
    UI.text('out-slr-hero', wonText(r.method === 'equalPrincipal' ? r.firstMonthly : r.monthly));
    UI.text('out-slr-hero-sub', methodLabel(r.method) + ' · ' + r.repayYears + '년(' + r.months + '개월) · 연 ' + r.ratePct + '% · 총 이자 ' + wonText(r.totalInterest));
    UI.text('out-slr-first', wonText(r.firstMonthly));
    UI.text('out-slr-last', wonText(r.lastMonthly));
    UI.text('out-slr-interest', wonText(r.phaseInterest));
    UI.text('out-slr-grace', wonText(r.graceInterest));
    UI.text('out-slr-total-interest', wonText(r.totalInterest));
    UI.text('out-slr-total-pay', wonText(r.totalPay));
    UI.text('out-slr-grace-monthly', wonText(r.graceMonthlyInterest));
    UI.text('out-slr-months', r.months + '개월');

    UI.html('slr-calc-body', repayBodyHtml(r));
    UI.html('slr-term-body', repayTermBodyHtml(r));
    UI.text('slr-note', repayNote(r));
    listWarnings('slr-warning', r.warnings);
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var tab = readTab();
    if (tab === 'icl') {
      var r = lastIcl;
      if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
      var cond = r.yearLabel + ' · 총급여 ' + wonText(r.grossSalary) + ' · ' + (r.grad ? '대학원 대출 25%' : '학부 대출 20%') +
        (r.voluntary > 0 ? ' · 자발적 상환 ' + wonText(r.voluntary) : '');
      lastSummary =
        '[세후지갑 학자금대출 상환 — 취업 후 상환(ICL)]\n' +
        '조건: ' + cond + '\n' +
        '· 연간 소득금액: ' + wonText(r.annualIncome) + ' (근로소득공제 ' + wonText(r.earnedDeduction) + ' 차감)\n' +
        '· 상환기준소득: ' + wonText(r.threshold) + ' (총급여 ' + wonText(r.grossThreshold) + ')\n' +
        '· 초과금액: ' + wonText(r.excess) + ' × ' + r.ratePct + '%' + (r.minApplied ? ' → 최소부담 36만 원 적용' : '') + '\n' +
        '· 연간 의무상환액: ' + wonText(r.finalAnnual) + ' · 월 ' + wonText(r.monthly) + '\n' +
        '· 반대 연도 기준: ' + wonText(r.otherFinal) + ' (' + wonText(Math.abs(r.changeAmount)) + (r.changeAmount >= 0 ? ' 감소' : ' 증가') + ')';
      lastCard = {
        title: '학자금대출 상환 — 취업 후 상환(ICL)',
        subtitle: cond,
        headline: { label: '연간 의무상환액', value: wonText(r.finalAnnual), sub: '월 원천공제 ' + wonText(r.monthly) + ' · 상환율 ' + r.ratePct + '%' },
        rows: [
          { label: '연간 소득금액', value: wonText(r.annualIncome) },
          { label: '상환기준소득', value: wonText(r.threshold) },
          { label: '초과금액', value: wonText(r.excess) },
          { label: '계산 의무상환액', value: wonText(r.rawAmount) + (r.minApplied ? ' → 최소부담' : '') },
          { label: '월 원천공제', value: wonText(r.monthly) },
          { label: '반대 연도 기준', value: wonText(r.otherFinal) }
        ],
        notes: [
          '취업 후 학자금 상환 특별법 제18조·시행령 제10조 — (연간 소득금액 − 상환기준소득) × 상환율(학부 20%·대학원 25%) − 자발적 상환액, 최소 연 36만 원.',
          r.year === '2027' ? '2027년 상환기준소득 3,240만 원의 소득금액 환산 2,229만 원은 교육부 고시 전 추정치입니다.' : '2026년 귀속 상환기준소득 3,037만 원 = 소득금액 2,056만 원(교육부 고시 제2026-12호).'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      var p = lastRepay;
      if (!p || !p.valid) { lastSummary = ''; lastCard = null; return; }
      var cond2 = '대출원금 ' + wonText(p.principal) + ' · 연 ' + p.ratePct + '% · 거치 ' + p.graceYears + '년 + 상환 ' + p.repayYears + '년 · ' + methodLabel(p.method);
      lastSummary =
        '[세후지갑 학자금대출 상환 — 일반 상환]\n' +
        '조건: ' + cond2 + '\n' +
        '· 월 상환액(원리금균등): ' + wonText(p.monthly) + '\n' +
        '· 첫 달 ~ 마지막 달(원금균등): ' + wonText(p.firstMonthly) + ' ~ ' + wonText(p.lastMonthly) + '\n' +
        '· 상환기간 이자: ' + wonText(p.phaseInterest) + ' · 거치기간 이자: ' + wonText(p.graceInterest) + '\n' +
        '· 총 이자: ' + wonText(p.totalInterest) + ' · 총 상환액: ' + wonText(p.totalPay);
      lastCard = {
        title: '학자금대출 상환 — 일반 상환',
        subtitle: cond2,
        headline: { label: '월 상환액', value: wonText(p.method === 'equalPrincipal' ? p.firstMonthly : p.monthly), sub: methodLabel(p.method) + ' · 총 이자 ' + wonText(p.totalInterest) },
        rows: [
          { label: '대출원금', value: wonText(p.principal) },
          { label: '연 금리', value: p.ratePct + '%' },
          { label: '거치기간 월 이자', value: wonText(p.graceMonthlyInterest) },
          { label: '첫 달 납입액', value: wonText(p.firstMonthly) },
          { label: '마지막 달 납입액', value: wonText(p.lastMonthly) },
          { label: '총 상환액', value: wonText(p.totalPay) }
        ],
        notes: [
          '일반 상환 학자금대출 — 거치기간은 이자만 납부, 상환기간은 원리금균등 또는 원금균등 분할상환(최장 거치 10년 + 상환 10년).',
          '금리 1.70%는 2026학년도 2학기 고시 금리(교육부 고시 제2026-12호), 2027학년도 1학기 금리는 고시 전입니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    }
  }

  /* ---------- 탭·렌더 ---------- */
  function render() {
    var isRepay = readTab() === 'repay';
    ['sl-icl-form', 'result-sl-icl', 'sl-icl-table-card', 'sl-icl-compare-card'].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = isRepay;
    });
    ['sl-repay-form', 'result-sl-repay', 'sl-repay-table-card', 'sl-repay-term-card'].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = !isRepay;
    });
    renderIcl();
    renderRepay();
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var iclForm = $('sl-icl-form');
    var repayForm = $('sl-repay-form');
    if (!iclForm && !repayForm) return;

    ['sl-gross', 'sl-other', 'sl-voluntary', 'sl-remaining'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['sl-principal'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['sl-grace', 'sl-repay-years'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    if ($('sl-rate')) UI.bindDecimalInput($('sl-rate'), render);

    [iclForm, repayForm].forEach(function (form) {
      if (!form) return;
      form.addEventListener('input', render);
      form.addEventListener('change', render);
      UI.bindChips(form, render);
    });

    ['tab-icl', 'tab-repay'].concat(ICL_RADIOS, METHOD_RADIOS, ['sl-grad']).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'student-loan.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-student-loan-' + SHARE.stamp() + '.png'; },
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
