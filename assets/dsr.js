/* =========================================================
   주담대 DSR·스트레스 DSR 한도 계산기 페이지 로직
   - 계산은 calc-core.js의 Calc.dsrLimit 에서만 합니다.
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

  /* ---------- 입력 읽기 ---------- */
  function currentTerm() {
    if (checked('term-50')) return 50;
    if (checked('term-40')) return 40;
    return 30;
  }

  function currentMethod() {
    return checked('method-equal-principal') ? 'equalPrincipal' : 'equalPayment';
  }

  function currentType() {
    if (checked('type-periodic')) return 'periodic';
    if (checked('type-mixed')) return 'mixed';
    return 'variable';
  }

  function currentFixed() {
    if (checked('fixed-30')) return 30;
    if (checked('fixed-20')) return 20;
    if (checked('fixed-15')) return 15;
    if (checked('fixed-10')) return 10;
    return 5;
  }

  function currentRegion() {
    return checked('region-local') ? 'local' : 'capital';
  }

  function currentSector() {
    return checked('sector-nonbank') ? 'nonBank' : 'bank';
  }

  function collectInput() {
    return {
      income: val('income'),
      existingAnnual: val('existing'),
      ratePct: val('rate'),
      termYears: currentTerm(),
      method: currentMethod(),
      rateType: currentType(),
      fixedYears: currentFixed(),
      region: currentRegion(),
      sector: currentSector()
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    var input = collectInput();
    return {
      income: input.income,
      existing: input.existingAnnual,
      rate: input.ratePct,
      term: input.termYears,
      method: input.method,
      type: input.rateType,
      fixed: input.fixedYears,
      region: input.region,
      sector: input.sector
    };
  }

  function checkRadio(id) {
    var el = $(id);
    if (el) { el.checked = true; return true; }
    return false;
  }

  function applyParams(q) {
    var applied = false;

    var income = UI.parse(q.income);
    if (q.income != null && income > 0 && $('income')) {
      $('income').value = UI.won(income);
      applied = true;
    }
    var existing = UI.parse(q.existing);
    if (q.existing != null && existing >= 0 && $('existing')) {
      $('existing').value = UI.won(existing);
      applied = true;
    }
    var rate = UI.parse(q.rate);
    if (q.rate != null && rate >= 0 && $('rate')) {
      $('rate').value = String(rate);
      applied = true;
    }

    var termMap = { '30': 'term-30', '40': 'term-40', '50': 'term-50' };
    if (q.term && termMap[String(q.term)] && checkRadio(termMap[String(q.term)])) applied = true;

    var methodMap = { equalPayment: 'method-equal-payment', equalPrincipal: 'method-equal-principal' };
    if (q.method && methodMap[q.method] && checkRadio(methodMap[q.method])) applied = true;

    var typeMap = { variable: 'type-variable', mixed: 'type-mixed', periodic: 'type-periodic' };
    if (q.type && typeMap[q.type] && checkRadio(typeMap[q.type])) applied = true;

    var fixedMap = { '5': 'fixed-5', '10': 'fixed-10', '15': 'fixed-15', '20': 'fixed-20', '30': 'fixed-30' };
    if (q.fixed && fixedMap[String(q.fixed)] && checkRadio(fixedMap[String(q.fixed)])) applied = true;

    var regionMap = { capital: 'region-capital', local: 'region-local' };
    if (q.region && regionMap[q.region] && checkRadio(regionMap[q.region])) applied = true;

    var sectorMap = { bank: 'sector-bank', nonBank: 'sector-nonbank' };
    if (q.sector && sectorMap[q.sector] && checkRadio(sectorMap[q.sector])) applied = true;

    return applied;
  }

  function recoValues() {
    var out = {};
    var input = collectInput();
    if (input.income > 0) out.income = input.income;
    out.existing = input.existingAnnual;
    if (input.ratePct > 0) out.rate = input.ratePct;
    out.termYears = input.termYears;
    out.method = input.method;
    if (lastResult && lastResult.maxLoan > 0) out.limit = lastResult.maxLoan;
    return out;
  }

  /* ---------- DSR 비율 게이지 ---------- */
  function renderGauge(r) {
    var el = $('dsr-gauge');
    if (!el) return;
    if (!r.valid) {
      el.innerHTML = '<p class="result-note">세전 연봉을 입력하면 DSR 비율이 여기에 표시됩니다.</p>';
      return;
    }

    var limit = r.limitPct;
    var existingPct = Math.max(0, Math.min(100, r.existingDsrPct));
    var stressPct = Math.max(existingPct, Math.min(100, r.stressDsrPct));
    var newPct = Math.max(0, stressPct - existingPct);
    var newActualPct = Math.max(0, r.stressDsrPct - r.existingDsrPct);

    var html = [];
    html.push('<div class="dsr-gauge__track" role="img" aria-label="DSR 비율: 기존 대출 ' +
      UI.pct(r.existingDsrPct, 1) + ', 신규 주담대 포함 스트레스 DSR ' + UI.pct(r.stressDsrPct, 1) +
      ', 한도 ' + limit + '%">');
    html.push('<span class="dsr-gauge__bar dsr-gauge__bar--existing" style="width:' + existingPct.toFixed(2) + '%"></span>');
    html.push('<span class="dsr-gauge__bar dsr-gauge__bar--new" style="left:' + existingPct.toFixed(2) +
      '%;width:' + newPct.toFixed(2) + '%"></span>');
    html.push('<span class="dsr-gauge__limit" style="left:calc(' + limit + '% - 1px)"><span>한도 ' + limit + '%</span></span>');
    html.push('</div>');
    html.push('<div class="dsr-gauge__axis"><span>0%</span><span>100%</span></div>');
    html.push('<ul class="dsr-gauge__legend">');
    html.push('<li><i class="dsr-dot dsr-dot--existing"></i>기존 대출 <b>' + UI.pct(r.existingDsrPct, 1) + '</b></li>');
    html.push('<li><i class="dsr-dot dsr-dot--new"></i>신규 주담대 <b>' + UI.pct(newActualPct, 1) + '</b></li>');
    html.push('<li>스트레스 DSR <b>' + UI.pct(r.stressDsrPct, 1) + '</b></li>');
    html.push('<li>일반 DSR(실제 금리) <b>' + UI.pct(r.generalDsrPct, 1) + '</b></li>');
    html.push('</ul>');
    el.innerHTML = html.join('');
  }

  /* ---------- 금리 변동 비교 표 ---------- */
  function renderComparison(r) {
    var body = $('compare-body');
    if (!body) return;
    var rows = r.comparison.map(function (c) {
      var label;
      if (c.isCurrent) label = '현재 금리';
      else label = (c.deltaPct > 0 ? '+' : '−') + Math.abs(c.deltaPct).toFixed(1) + '%p';

      var diff;
      if (c.isCurrent) diff = '—';
      else if (c.diff > 0) diff = '<span class="diff-up">+' + UI.won(c.diff) + '원</span>';
      else if (c.diff < 0) diff = '<span class="diff-down">−' + UI.won(-c.diff) + '원</span>';
      else diff = '0원';

      return '<tr' + (c.isCurrent ? ' class="is-current"' : '') + '>' +
        '<td>' + label + '</td>' +
        '<td>' + UI.pct(c.ratePct, 2) + '</td>' +
        '<td>' + UI.pct(c.stressRatePct, 2) + '</td>' +
        '<td>' + (r.valid ? UI.won(c.maxLoan) + '원' : '—') + '</td>' +
        '<td>' + (r.valid ? diff : '—') + '</td></tr>';
    }).join('');
    body.innerHTML = rows;
  }

  /* ---------- 화면 렌더 ---------- */
  function render() {
    var fixedField = $('fixed-field');
    if (fixedField) fixedField.hidden = currentType() === 'variable';

    var input = collectInput();
    var r = Calc.dsrLimit(input);
    lastResult = r;

    UI.text('out-cond', r.regionLabel + ' · ' + r.rateTypeLabel +
      (r.rateType === 'variable' ? '' : ' ' + r.fixedYears + '년') +
      ' · ' + r.sectorLabel + ' ' + r.limitPct + '%');

    /* 히어로: 최대 주담대 한도 */
    if (!r.valid) {
      UI.text('out-limit', '—');
      UI.text('out-limit-sub', '세전 연봉을 입력하면 빌릴 수 있는 주담대 한도를 계산합니다.');
    } else if (r.maxLoan <= 0) {
      UI.text('out-limit', '0원');
      UI.text('out-limit-sub', '기존 대출 상환액만으로 DSR 한도를 채워 신규 대출 여력이 없습니다.');
    } else {
      UI.text('out-limit', UI.won(r.maxLoan) + '원');
      UI.text('out-limit-sub', '연소득 ' + UI.won(r.income) + '원 · DSR ' + r.limitPct +
        '% · 스트레스 금리 +' + UI.pct(r.stressAddPct, 3) + 'p 적용');
    }

    /* 스트레스 적용 금리 */
    UI.text('out-stress-rate', UI.pct(r.stressRatePct, 2));
    UI.text('out-stress-add', '기준 ' + UI.pct(r.stressBasePct, 2) + ' × 반영 ' +
      UI.pct(r.stressRatioPct, 0) + ' = +' + UI.pct(r.stressAddPct, 3) + 'p');

    /* 월 예상 상환액 (실제 약정 금리 기준) */
    UI.text('out-monthly', UI.won(r.monthlyPayment) + '원');
    UI.text('out-monthly-sub', r.method === 'equalPrincipal'
      ? '원금균등 첫 달 기준 · 약정 금리 ' + UI.pct(r.ratePct, 2)
      : '원리금균등 매월 같은 금액 · 약정 금리 ' + UI.pct(r.ratePct, 2));

    /* 연간 상환 여력 · 일반 DSR */
    UI.text('out-budget', UI.won(r.annualBudget) + '원');
    UI.text('out-budget-sub', '연소득의 ' + r.limitPct + '% − 기존 대출 연 ' + UI.won(r.existingAnnual) + '원');
    UI.text('out-general-dsr', UI.pct(r.generalDsrPct, 1));
    UI.text('out-general-dsr-sub', '스트레스 DSR ' + UI.pct(r.stressDsrPct, 1) + ' (한도 ' + r.limitPct + '%)');

    /* 경고 */
    var box = $('dsr-warning');
    if (box) {
      if (r.warnings.length) {
        box.hidden = false;
        box.innerHTML = r.warnings.map(function (t) {
          return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>';
        }).join('');
      } else {
        box.hidden = true;
        box.innerHTML = '';
      }
    }

    renderGauge(r);
    renderComparison(r);

    /* 적용 규칙 한 줄 */
    if (r.valid) {
      UI.text('out-rule',
        r.regionLabel + ' ' + r.rateTypeLabel +
        (r.rateType === 'variable' ? '' : ' ' + r.fixedYears + '년 고정') +
        ' 기준 스트레스 가산은 ' + UI.pct(r.stressAddPct, 3) + 'p입니다. 심사 금리 ' +
        UI.pct(r.stressRatePct, 2) + '로 ' + r.termYears + '년 ' + r.methodLabel +
        ' 상환할 때 연 원리금이 연소득의 ' + r.limitPct + '%(연 ' + UI.won(r.annualCap) +
        '원)에 닿는 원금이 ' + UI.won(r.maxLoan) + '원입니다.');
    } else {
      UI.text('out-rule', '스트레스 금리는 실제 이자에 붙지 않고, 대출 한도를 심사할 때만 쓰는 가정 금리입니다.');
    }

    /* 요약 문장 */
    if (r.valid && r.maxLoan > 0) {
      var summary = '연소득 ' + UI.won(r.income) + '원, 기존 대출 연 ' + UI.won(r.existingAnnual) + '원, ' +
        '예상 금리 연 ' + UI.pct(r.ratePct, 2) + ' · ' + r.termYears + '년 ' + r.methodLabel + ' · ' +
        r.regionLabel + ' ' + r.rateTypeLabel +
        (r.rateType === 'variable' ? '' : ' ' + r.fixedYears + '년 고정') + ' · ' + r.sectorLabel + ' ' +
        r.limitPct + '% 기준으로, 스트레스 금리를 ' + UI.pct(r.stressAddPct, 3) + 'p 더한 심사 금리 ' +
        UI.pct(r.stressRatePct, 2) + '를 적용하면 최대 주담대 한도는 ' + UI.won(r.maxLoan) + '원입니다. ' +
        '실제 금리 기준 월 상환액은 ' + UI.won(r.monthlyPayment) + '원, 일반 DSR은 ' +
        UI.pct(r.generalDsrPct, 1) + ', 스트레스 DSR은 ' + UI.pct(r.stressDsrPct, 1) + '입니다.';
      UI.text('dsr-summary', summary);
    } else {
      UI.text('dsr-summary', '모든 결과는 입력값과 2026년 하반기 스트레스 DSR 행정지도를 바탕으로 한 참고용 추정치입니다. 실제 한도는 LTV·DTI와 금융기관 심사에 따라 달라집니다.');
    }

    /* 결과 요약 텍스트·이미지 카드 */
    if (r.valid && r.maxLoan > 0) {
      var cond = '연소득 ' + UI.won(r.income) + '원 · 기존 대출 연 ' + UI.won(r.existingAnnual) + '원 · 금리 연 ' +
        UI.pct(r.ratePct, 2) + ' · ' + r.termYears + '년 · ' + r.methodLabel + ' · ' +
        r.regionLabel + ' ' + r.rateTypeLabel +
        (r.rateType === 'variable' ? '' : ' ' + r.fixedYears + '년 고정') + ' · ' + r.sectorLabel + ' ' + r.limitPct + '%';
      lastSummary =
        '[세후지갑 주담대 DSR 한도 계산기]\n' +
        '조건: ' + cond + '\n' +
        '· 스트레스 가산 금리: +' + UI.pct(r.stressAddPct, 3) + 'p (심사 금리 ' + UI.pct(r.stressRatePct, 2) + ')\n' +
        '· 최대 주담대 한도: ' + UI.won(r.maxLoan) + '원\n' +
        '· 월 예상 상환액(실제 금리): ' + UI.won(r.monthlyPayment) + '원\n' +
        '· 일반 DSR: ' + UI.pct(r.generalDsrPct, 1) + ' · 스트레스 DSR: ' + UI.pct(r.stressDsrPct, 1) +
        ' (한도 ' + r.limitPct + '%)';
      lastCard = {
        title: '주담대 DSR 한도',
        subtitle: cond,
        headline: {
          label: '최대 주담대 한도',
          value: UI.won(r.maxLoan) + '원',
          sub: '스트레스 금리 +' + UI.pct(r.stressAddPct, 3) + 'p → 심사 금리 ' + UI.pct(r.stressRatePct, 2)
        },
        rows: [
          { label: '스트레스 적용 금리', value: UI.pct(r.stressRatePct, 2) + ' (+' + UI.pct(r.stressAddPct, 3) + 'p)' },
          { label: '월 예상 상환액 (실제 금리)', value: UI.won(r.monthlyPayment) + '원' },
          { label: '일반 DSR (실제 금리)', value: UI.pct(r.generalDsrPct, 1) },
          { label: '스트레스 DSR', value: UI.pct(r.stressDsrPct, 1) + ' (한도 ' + r.limitPct + '%)' },
          { label: '연간 상환 여력', value: UI.won(r.annualBudget) + '원' }
        ],
        notes: [
          '2026년 하반기 금융위원회 3단계 스트레스 DSR 행정지도 기준입니다.',
          '실제 한도는 LTV·DTI와 금융기관 심사에 따라 달라질 수 있습니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      lastSummary = '';
      lastCard = null;
    }

    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('dsr-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    UI.bindNumberInput($('income'), render);
    UI.bindNumberInput($('existing'), render);
    UI.bindDecimalInput($('rate'), render);

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'dsr.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-dsr-' + SHARE.stamp() + '.png'; },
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
