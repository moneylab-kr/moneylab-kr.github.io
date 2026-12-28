/* =========================================================
   종합소득세(N잡·부업) 계산기 페이지 로직
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function setValue(id, v) { var el = $(id); if (el) el.value = v; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var BIZ = (typeof Calc !== 'undefined' && Calc.BIZ_TYPES) ? Calc.BIZ_TYPES : {};
  var QUICK = [5000000, 12000000, 20000000, 30000000];

  /* ---------- 입력 읽기 ---------- */
  function readBizMode() { return checked('biz-mode-actual') ? 'actual' : 'simple'; }

  function readInput(over) {
    var o = over || {};
    var input = {
      salaryGross: val('sal-gross'),
      dependents: val('dependents'),
      children: val('children'),
      salaryPaidAuto: checked('sal-paid-auto'),
      salaryPaid: val('sal-paid'),
      bizRevenue: val('biz-revenue'),
      bizMode: readBizMode(),
      bizType: selected('biz-type'),
      bizRatePct: val('biz-rate'),
      bizOverPct: val('biz-over'),
      bizWithhold: selected('biz-withhold') !== 'no',
      otherRevenue: val('other-revenue'),
      otherInclude: checked('other-include'),
      financeIncome: val('finance-income'),
      extraDeduction: val('extra-deduction'),
      extraCredit: val('extra-credit')
    };
    for (var k in o) {
      if (Object.prototype.hasOwnProperty.call(o, k)) input[k] = o[k];
    }
    return input;
  }

  /* ---------- 업종 → 경비율 채우기 ---------- */
  function fillBizRates(key) {
    var t = BIZ[key];
    if (!t) return;
    if (key === 'direct') {
      setValue('biz-rate', '');
      setValue('biz-over', '0');
    } else {
      setValue('biz-rate', String(t.basePct));
      setValue('biz-over', String(t.overPct || 0));
    }
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      sal: val('sal-gross'),
      deps: val('dependents'),
      kids: val('children'),
      paidauto: checked('sal-paid-auto') ? '1' : '0',
      paid: val('sal-paid'),
      bizmode: readBizMode(),
      biztype: selected('biz-type'),
      brev: val('biz-revenue'),
      brate: ($('biz-rate') && String($('biz-rate').value || '').trim() === '') ? '' : val('biz-rate'),
      bover: ($('biz-over') && String($('biz-over').value || '').trim() === '') ? '' : val('biz-over'),
      bwith: selected('biz-withhold'),
      orev: val('other-revenue'),
      oinc: checked('other-include') ? '1' : '0',
      fin: val('finance-income'),
      ded: val('extra-deduction'),
      cr: val('extra-credit')
    };
  }

  function applyParams(q) {
    var applied = false;
    var salField = $('sal-gross');
    if (q.sal != null && salField) { salField.value = UI.won(UI.parse(q.sal)); applied = true; }
    if (q.deps && $('dependents')) { $('dependents').value = String(UI.parse(q.deps)); applied = true; }
    if (q.kids != null && q.kids !== '' && $('children')) { $('children').value = String(UI.parse(q.kids)); applied = true; }
    if (q.paidauto === '1' || q.paidauto === '0') {
      var pa = $('sal-paid-auto');
      if (pa) { pa.checked = q.paidauto === '1'; applied = true; }
    }
    if (q.paid != null && q.paid !== '' && $('sal-paid')) {
      $('sal-paid').value = UI.won(UI.parse(q.paid));
      applied = true;
    }
    if (q.bizmode === 'simple' || q.bizmode === 'actual') {
      var mr = $(q.bizmode === 'actual' ? 'biz-mode-actual' : 'biz-mode-simple');
      if (mr) { mr.checked = true; applied = true; }
    }
    if (q.biztype && BIZ[q.biztype] && $('biz-type')) {
      $('biz-type').value = q.biztype;
      fillBizRates(q.biztype);
      applied = true;
    }
    if (q.brev != null && $('biz-revenue')) { $('biz-revenue').value = UI.won(UI.parse(q.brev)); applied = true; }
    var brate = UI.parse(q.brate);
    if (q.brate != null && q.brate !== '' && $('biz-rate')) { $('biz-rate').value = String(brate); applied = true; }
    var bover = UI.parse(q.bover);
    if (q.bover != null && q.bover !== '' && $('biz-over')) { $('biz-over').value = String(bover); applied = true; }
    if ((q.bwith === 'yes' || q.bwith === 'no') && $('biz-withhold')) {
      $('biz-withhold').value = q.bwith;
      applied = true;
    }
    if (q.orev != null && $('other-revenue')) { $('other-revenue').value = UI.won(UI.parse(q.orev)); applied = true; }
    if (q.oinc === '1' || q.oinc === '0') {
      var oi = $('other-include');
      if (oi) { oi.checked = q.oinc === '1'; applied = true; }
    }
    if (q.fin != null && $('finance-income')) { $('finance-income').value = UI.won(UI.parse(q.fin)); applied = true; }
    if (q.ded != null && $('extra-deduction')) { $('extra-deduction').value = UI.won(UI.parse(q.ded)); applied = true; }
    if (q.cr != null && $('extra-credit')) { $('extra-credit').value = UI.won(UI.parse(q.cr)); applied = true; }
    return applied;
  }

  function recoValues() {
    return {
      salary: val('sal-gross'),
      deps: val('dependents'),
      kids: val('children'),
      business: val('biz-revenue'),
      bizRate: readBizMode() === 'actual' ? val('biz-rate') : val('biz-rate')
    };
  }

  /* ---------- 요약·카드 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }

  function buildShare(r) {
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var sign = r.settle > 0 ? '추가 납부' : (r.settle < 0 ? '환급' : '정산 없음');
    var amount = Math.abs(r.settle);
    var cond = '총급여 ' + wonText(r.salaryGross) + ' · 사업수입 ' + wonText(r.business.revenue) +
      (r.otherRevenue > 0 ? ' · 기타 ' + wonText(r.otherRevenue) : '') +
      (r.financeIncome > 0 ? ' · 금융 ' + wonText(r.financeIncome) : '') +
      ' · 부양가족 ' + r.dependents + '명';
    lastSummary =
      '[세후지갑 종합소득세 계산기]' + '\n' +
      '조건: ' + cond + '\n' +
      '· 종합소득금액: ' + wonText(r.totalIncome) + '\n' +
      '· 소득공제: ' + wonText(r.deductionTotal) + '\n' +
      '· 과세표준: ' + wonText(r.taxBase) + '\n' +
      '· 결정세액(소득세): ' + wonText(r.determined) + '\n' +
      '· 지방소득세: ' + wonText(r.localTax) + '\n' +
      '· 미리 낸 세금(지방 포함): ' + wonText(r.paidTotal) + '\n' +
      '· 5월 ' + sign + ': ' + wonText(amount);
    lastCard = {
      title: '종합소득세 정산',
      subtitle: cond,
      headline: {
        label: '5월 ' + sign + ' 예상',
        value: wonText(amount),
        sub: '결정세액 ' + signed(r.determinedTotal) + ' · 기납부 ' + wonText(r.paidTotal)
      },
      rows: [
        { label: '종합소득금액', value: wonText(r.totalIncome) },
        { label: '과세표준', value: wonText(r.taxBase) },
        { label: '결정세액 (지방 포함)', value: wonText(r.determinedTotal) },
        { label: '미리 낸 세금', value: wonText(r.paidTotal) }
      ],
      notes: [
        '2026년 귀속 소득세법(기본세율 6~45%, 지방소득세 10%) 기준 추정치입니다.',
        '실제 세액은 장부·증빙, 세액감면, 부양가족 변동에 따라 달라질 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function signed(n) { return UI.won(n) + '원'; }

  /* ---------- 표시 ---------- */
  function row(label, value, opts) {
    opts = opts || {};
    var style = opts.bold ? ' style="font-weight:750"' : '';
    var cls = opts.accent ? ' style="font-weight:750;color:var(--accent-dark)"' : style;
    return '<tr><td>' + UI.escape(label) + '</td><td' + cls + '>' + UI.escape(value) + '</td></tr>';
  }

  function renderCalc() {
    var r = Calc.comprehensiveSettlement(readInput());
    last = r;

    /* 근로 기납부 자동 추정 값은 입력창에도 보여 줍니다 */
    if (r.salaryPaidAuto && $('sal-paid')) $('sal-paid').value = UI.won(r.salaryPaid);

    if (!r.valid) {
      UI.text('out-hero-label', '5월 추가 납부 예상');
      UI.html('out-hero', '—');
      UI.text('out-hero-sub', '소득을 입력하면 정산액이 나옵니다');
      UI.text('out-rate', '—');
      UI.text('out-income', '0원');
      UI.text('out-taxbase', '0원');
      UI.text('out-burden', '0원');
      UI.text('out-paid', '0원');
      UI.text('out-rate-note', '근로·사업·기타·금융소득 중 하나 이상을 입력하세요.');
      UI.html('inc-body', '<tr><td colspan="2">소득을 입력하면 계산 내역이 표시됩니다.</td></tr>');
      UI.text('inc-summary', '');
      UI.html('inc-warning', '');
      UI.show('inc-warning', false);
      renderQuick();
      buildShare(r);
      if (SHARE) SHARE.syncReco();
      return;
    }

    var sign = r.settle > 0 ? '추가 납부' : (r.settle < 0 ? '환급' : '정산 없음');
    var amount = Math.abs(r.settle);
    UI.text('out-hero-label', '5월 ' + sign + ' 예상');
    UI.html('out-hero', UI.won(amount) + '<span style="font-size:.55em;font-weight:700">원</span>');
    UI.text('out-hero-sub',
      '결정세액 ' + wonText(r.determinedTotal) + ' − 미리 낸 세금 ' + wonText(r.paidTotal));
    UI.text('out-rate', '최고 ' + UI.pct(r.ratePct, 0) + ' 구간');
    UI.text('out-income', wonText(r.totalIncome));
    UI.text('out-taxbase', wonText(r.taxBase));
    UI.text('out-burden', wonText(r.determinedTotal));
    UI.text('out-paid', wonText(r.paidTotal));

    var note = '산출세액 ' + wonText(r.calcTax) + ' − 세액공제 ' + wonText(r.creditUsed) +
      ' = 결정세액 ' + wonText(r.determined) + ', 여기에 지방소득세 10%(' + wonText(r.localTax) + ')를 더했습니다.';
    if (r.financeMethod === 'separate') {
      note += ' 금융소득은 분리과세 방식(14%)이 더 커서 그 방식으로 계산했습니다.';
    } else if (r.financeMethod === 'aggregate') {
      note += ' 금융소득 비교과세에서 종합과세 방식이 더 커서 그 방식으로 계산했습니다.';
    }
    UI.text('out-rate-note', note);

    /* 상세 표 */
    var rows = [];
    if (r.salaryGross > 0) {
      rows.push(row('근로소득 총급여', wonText(r.salaryGross)));
      rows.push(row('− 근로소득공제', '−' + wonText(r.salaryDeduction)));
      rows.push(row('근로소득금액', wonText(r.salaryIncome)));
    }
    if (r.business.revenue > 0) {
      rows.push(row('사업소득 총수입', wonText(r.business.revenue)));
      rows.push(row('− 필요경비 (' + (r.business.mode === 'actual' ? '실제 경비율' : '단순경비율') + ' ' +
        UI.pct(r.business.expenseRatePct, 1) + ')', '−' + wonText(r.business.expense)));
      rows.push(row('사업소득금액 (' + r.bizType.label + ')', wonText(r.business.income)));
    }
    if (r.otherRevenue > 0) {
      rows.push(row('기타소득 지급액', wonText(r.otherRevenue)));
      rows.push(row('− 필요경비 60%', '−' + wonText(r.otherExpense)));
      rows.push(row('기타소득금액' + (r.otherAggregated ? ' (종합과세 합산)' : ' (분리과세 종결)'), wonText(r.otherIncome)));
    }
    if (r.financeIncome > 0) {
      rows.push(row('이자·배당 금융소득' + (r.financeAggregated ? ' (전액 합산)' : ' (분리과세 종결)'), wonText(r.financeIncome)));
    }
    rows.push(row('종합소득금액', wonText(r.totalIncome), { bold: true }));
    rows.push(row('− 인적공제 (' + r.dependents + '명)', '−' + wonText(r.personalDeduction)));
    if (r.insurance > 0) rows.push(row('− 4대 보험료 (근로자 부담 추정)', '−' + wonText(r.insurance)));
    if (r.extraDeduction > 0) rows.push(row('− 기타 소득공제', '−' + wonText(r.extraDeduction)));
    rows.push(row('소득공제 합계', wonText(r.deductionTotal)));
    rows.push(row('과세표준', wonText(r.taxBase), { bold: true }));
    if (r.calcTax > 0) {
      rows.push(row('산출세액 (' + UI.pct(r.ratePct, 0) + ' 구간)', wonText(r.calcTax)));
      if (r.wageCredit > 0) rows.push(row('− 근로소득세액공제', '−' + wonText(r.wageCredit)));
      if (r.childCredit > 0) rows.push(row('− 자녀세액공제', '−' + wonText(r.childCredit)));
      rows.push(row('− 표준세액공제', '−' + wonText(r.standardCredit)));
      if (r.extraCredit > 0) rows.push(row('− 기타 세액공제', '−' + wonText(r.extraCredit)));
    }
    rows.push(row('결정세액 (소득세)', wonText(r.determined)));
    rows.push(row('+ 지방소득세 10%', wonText(r.localTax)));
    rows.push(row('총 부담 세액', wonText(r.determinedTotal), { bold: true }));
    if (r.salaryPaid > 0) rows.push(row('− 근로 원천징수 (연말정산 추정)', '−' + wonText(r.salaryPaid)));
    if (r.bizPaid > 0) rows.push(row('− 사업소득 3.3% 원천징수', '−' + wonText(r.bizPaid)));
    if (r.otherPaid > 0) rows.push(row('− 기타소득 8.8% 원천징수', '−' + wonText(r.otherPaid)));
    if (r.financePaid > 0) rows.push(row('− 금융소득 15.4% 원천징수', '−' + wonText(r.financePaid)));
    if (r.paidLocal > 0) rows.push(row('− 원천징수 지방소득세', '−' + wonText(r.paidLocal)));
    rows.push(row('5월 ' + sign, (r.settle < 0 ? '−' : '') + wonText(amount), { accent: true }));
    if (r.separateTax > 0) {
      rows.push(row('참고 · 분리과세로 종결된 세금', wonText(r.separateTax)));
    }
    UI.html('inc-body', rows.join(''));

    var msg = '총수입 ' + UI.shortWon(r.salaryGross + r.business.revenue + r.otherRevenue + r.financeIncome) +
      '에서 종합소득금액 ' + UI.shortWon(r.totalIncome) + ', 과세표준 ' + UI.shortWon(r.taxBase) +
      '이 나왔습니다. ';
    if (r.totalIncome <= 0) {
      msg += '기타·금융소득이 모두 분리과세로 종결되어 5월 종합소득세 신고 대상 소득이 없습니다.';
    } else if (r.settle > 0) {
      msg += '미리 낸 ' + UI.shortWon(r.paidTotal) + ' 외에 ' + UI.shortWon(r.settle) + '을 5월에 더 내야 하는 방향입니다.';
    } else if (r.settle < 0) {
      msg += '미리 낸 ' + UI.shortWon(r.paidTotal) + ' 가운데 ' + UI.shortWon(-r.settle) + '을 돌려받는 방향입니다.';
    } else {
      msg += '미리 낸 세금과 같아 추가 납부나 환급이 없습니다.';
    }
    UI.text('inc-summary', msg);

    if (r.warnings.length) {
      UI.html('inc-warning', r.warnings.join(' '));
      UI.show('inc-warning', true);
    } else {
      UI.html('inc-warning', '');
      UI.show('inc-warning', false);
    }

    renderQuick();
    buildShare(r);
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 사업 수입별 정산 표 ---------- */
  function renderQuick() {
    var base = readInput();
    if (base.salaryGross <= 0 && base.otherRevenue <= 0 && base.financeIncome <= 0) {
      UI.html('quick-body', '<tr><td colspan="4">회사 급여나 다른 소득을 넣으면 비교표가 채워집니다.</td></tr>');
      return;
    }
    var rows = QUICK.map(function (revenue) {
      var r = Calc.comprehensiveSettlement(readInput({ bizRevenue: revenue }));
      var settle = r.settle;
      var txt = (settle > 0 ? '+' : (settle < 0 ? '−' : '')) + UI.won(Math.abs(settle)) + '원';
      return '<tr><td>' + UI.won(revenue) + '원</td><td>' + UI.won(r.business.income) + '원</td>' +
        '<td>' + UI.won(r.taxBase) + '원</td><td>' + txt + '</td></tr>';
    });
    UI.html('quick-body', rows.join(''));
    UI.text('quick-caption', (base.bizType && BIZ[base.bizType] ? BIZ[base.bizType].label : '사업소득') +
      ' · ' + (base.bizMode === 'actual' ? '실제 경비율 ' + base.bizRatePct : '단순경비율 ' + base.bizRatePct) + '% 기준');
  }

  /* ---------- 프리셋 ---------- */
  var PRESETS = {
    njob: { 'sal-gross': '50,000,000', dependents: '2', children: '1', 'biz-revenue': '15,000,000', 'other-revenue': '0', 'finance-income': '0' },
    freelancer: { 'sal-gross': '0', dependents: '1', children: '0', 'biz-revenue': '30,000,000', 'other-revenue': '0', 'finance-income': '0' },
    youtuber: { 'sal-gross': '0', dependents: '1', children: '0', 'biz-revenue': '20,000,000', 'other-revenue': '8,000,000', 'finance-income': '0' }
  };
  var PRESET_BIZ = { njob: 'software', freelancer: 'developer', youtuber: 'youtube' };

  function bindPreset(id, name) {
    var btn = $(id);
    if (btn) btn.addEventListener('click', function () { applyPreset(name); });
  }

  function initPresets() {
    bindPreset('preset-njob', 'njob');
    bindPreset('preset-freelancer', 'freelancer');
    bindPreset('preset-youtuber', 'youtuber');
  }

  function applyPreset(name) {
    var p = PRESETS[name];
    if (!p) return;
    for (var id in p) { if (Object.prototype.hasOwnProperty.call(p, id)) setValue(id, p[id]); }
    var type = PRESET_BIZ[name];
    if (type && $('biz-type')) {
      $('biz-type').value = type;
      fillBizRates(type);
    }
    var simple = $('biz-mode-simple');
    if (simple) simple.checked = true;
    var oi = $('other-include');
    if (oi) oi.checked = false;
    render();
  }

  /* ---------- 모드·업종 라벨 ---------- */
  function syncModeLabel() {
    var actual = readBizMode() === 'actual';
    UI.text('biz-rate-label', actual ? '실제 경비율' : '단순경비율 (4,000만 원까지)');
    var t = BIZ[selected('biz-type')];
    UI.text('biz-rate-note', actual
      ? '장부·증빙으로 인정받는 실제 경비율을 넣으세요. 단순경비율보다 크면 세금이 줄어듭니다.'
      : (t && t.code
        ? '업종코드 ' + t.code + ' 기준 · 수입 4,000만 원 초과분은 입력한 초과율을 적용합니다.'
        : '업종을 고르면 2025년 귀속 단순경비율이 자동으로 채워집니다.'));
  }

  function render() {
    syncModeLabel();
    renderCalc();
  }

  function init() {
    var form = $('inc-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    ['sal-gross', 'dependents', 'children', 'sal-paid', 'biz-revenue', 'other-revenue', 'finance-income',
      'extra-deduction', 'extra-credit'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['biz-rate', 'biz-over'].forEach(function (id) {
      UI.bindDecimalInput($(id), render);
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['sal-paid-auto', 'other-include', 'biz-mode-simple', 'biz-mode-actual', 'biz-type', 'biz-withhold'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    var typeEl = $('biz-type');
    if (typeEl) {
      typeEl.addEventListener('change', function () {
        fillBizRates(typeEl.value);
        render();
      });
    }

    initPresets();

    if (SHARE) {
      SHARE.init({
        page: 'income.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-income-' + SHARE.stamp() + '.png'; },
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
