/* =========================================================
   기초연금 수급 자격·예상 연금액 (basic-pension.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.basicPensionCalc 로만 합니다.
   - 2026년 선정기준액 단독 247만·부부 395.2만 원, 기준연금액 349,700원(고시 제2026-156호)
   - 소득인정액 = 근로소득 (월 − 116만) × 70% + 기타소득 + 재산의 월 소득환산액(4% ÷ 12, 지역별 기본재산액)
   - 2027년: 1~3월 34만 9,700원 동결, 4월~ 개정안(38만·약 35.9만·34.97만 원) 기준
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  function currentHousehold() { return isChecked('bp-house-couple') ? 'couple' : 'single'; }
  function currentRegion() {
    if (isChecked('bp-region-city')) return 'city';
    if (isChecked('bp-region-rural')) return 'rural';
    return 'metro';
  }

  function currentInput() {
    return {
      year: isChecked('bp-year-2027') ? '2027' : '2026',
      household: currentHousehold(),
      region: currentRegion(),
      workIncome: val('bp-work'),
      otherIncome: val('bp-other'),
      property: val('bp-property'),
      finance: val('bp-finance'),
      debt: val('bp-debt'),
      luxuryCar: val('bp-car')
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      year: i.year,
      household: i.household,
      region: i.region,
      work: String(Math.round(i.workIncome)),
      other: String(Math.round(i.otherIncome)),
      property: String(Math.round(i.property)),
      finance: String(Math.round(i.finance)),
      debt: String(Math.round(i.debt)),
      car: String(Math.round(i.luxuryCar))
    };
  }

  var MONEY_FIELDS = [['work', 'bp-work'], ['other', 'bp-other'], ['property', 'bp-property'], ['finance', 'bp-finance'], ['debt', 'bp-debt'], ['car', 'bp-car']];

  function applyParams(q) {
    var applied = false;
    if (q.year === '2026' || q.year === '2027') {
      if ($('bp-year-2026')) $('bp-year-2026').checked = (q.year === '2026');
      if ($('bp-year-2027')) $('bp-year-2027').checked = (q.year === '2027');
      applied = true;
    }
    if (q.household === 'single' || q.household === 'couple') {
      if ($('bp-house-single')) $('bp-house-single').checked = q.household === 'single';
      if ($('bp-house-couple')) $('bp-house-couple').checked = q.household === 'couple';
      applied = true;
    }
    if (q.region === 'metro' || q.region === 'city' || q.region === 'rural') {
      if ($('bp-region-metro')) $('bp-region-metro').checked = q.region === 'metro';
      if ($('bp-region-city')) $('bp-region-city').checked = q.region === 'city';
      if ($('bp-region-rural')) $('bp-region-rural').checked = q.region === 'rural';
      applied = true;
    }
    for (var i = 0; i < MONEY_FIELDS.length; i++) {
      var key = MONEY_FIELDS[i][0], id = MONEY_FIELDS[i][1];
      if (q[key] == null || q[key] === '') continue;
      var n = UI.parse(q[key]);
      if (isFinite(n) && n >= 0 && $(id)) { $(id).value = UI.won(n); applied = true; }
    }
    return applied;
  }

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
      if (r) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : 'badge--over');
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function calcRows(r) {
    var out = [];
    out.push('<tr><td>월 소득평가액</td><td>근로 ' + wonText(r.workEval) + ' + 기타 ' + wonText(r.other) + '</td><td>' + wonText(r.incomeEval) + '</td></tr>');
    out.push('<tr><td>일반재산</td><td>' + wonText(r.property) + ' − 기본재산액 ' + wonText(r.baseProperty) + ' = ' + wonText(r.netGeneral) + '</td><td>—</td></tr>');
    out.push('<tr><td>금융재산</td><td>' + wonText(r.finance) + ' − 공제 ' + wonText(r.financeDeduct) + ' = ' + wonText(r.netFinance) + '</td><td>—</td></tr>');
    out.push('<tr><td>재산의 월 소득환산액</td><td>(' + wonText(r.netGeneral) + ' + ' + wonText(r.netFinance) + ' − 부채 ' + wonText(r.debt) + ') × 4% ÷ 12' + (r.car > 0 ? ' + 고급차·회원권 ' + wonText(r.car) + ' ÷ 12' : '') + '</td><td>' + wonText(r.assetEval) + '</td></tr>');
    out.push('<tr class="is-highlight"><td>월 소득인정액</td><td>소득평가액 + 재산의 월 소득환산액</td><td>' + wonText(r.recognized) + '</td></tr>');
    out.push('<tr><td>선정기준액 (' + r.householdLabel + ')</td><td>' + (r.year === '2027' ? '2027년 고시 전 — 2026년 값 적용' : '보건복지부고시 제2026-156호') + '</td><td>' + wonText(r.standard) + '</td></tr>');
    return out.join('');
  }

  function render() {
    var r = Calc.basicPensionCalc(currentInput());
    last = r;
    setBadge('out-bp-verdict', r);
    UI.text('out-bp-hero', wonText(r.household));
    UI.text('out-bp-hero-sub', r.yearLabel + ' · ' + r.householdLabel + ' · ' + r.regionLabel + ' · ' + r.tierLabel +
      (r.couple ? ' · 부부감액 각 ' + r.coupleReducePct + '%' : '') + (r.eligible ? '' : ' · 선정기준액 초과'));
    UI.text('out-bp-income', wonText(r.incomeEval));
    UI.text('out-bp-asset', wonText(r.assetEval));
    UI.text('out-bp-recognized', wonText(r.recognized));
    UI.text('out-bp-standard', wonText(r.standard));
    UI.text('out-bp-margin', (r.margin >= 0 ? '여유 ' : '초과 ') + wonText(Math.abs(r.margin)));
    UI.text('out-bp-base', wonText(r.baseAmount));
    UI.text('out-bp-couple', r.couple ? ('각 ' + r.coupleReducePct + '% · 1인 ' + wonText(r.perPerson)) : '해당 없음');
    UI.text('out-bp-annual', wonText(r.annual));
    UI.html('bp-calc-body', calcRows(r));
    listWarnings('bp-warning', r.warnings);
    UI.text('bp-note', r.yearLabel + ' 기준 · 만 65세 이상 · 소득인정액 = 월 소득평가액 + 재산의 월 소득환산액 · 근거: 기초연금법 제5조, 보건복지부고시 제2026-156호' + (r.year === '2027' ? ' · 2027년 4월~ 구간별 금액은 개정안 기준' : '') + '.');
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r) { lastSummary = ''; lastCard = null; return; }
    var cond = r.yearLabel + ' · ' + r.householdLabel + ' · ' + r.regionLabel;
    lastSummary =
      '[세후지갑 기초연금 수급 자격·예상 연금액]\n' +
      '조건: ' + cond + ' · 근로소득 월 ' + wonText(r.work) + ' · 기타소득 월 ' + wonText(r.other) + '\n' +
      '· 월 소득인정액: ' + wonText(r.recognized) + ' (소득평가액 ' + wonText(r.incomeEval) + ' + 재산 환산 ' + wonText(r.assetEval) + ')\n' +
      '· 선정기준액: ' + wonText(r.standard) + ' → ' + (r.eligible ? '수급 가능 (여유 ' + wonText(r.margin) + ')' : '초과 ' + wonText(-r.margin)) + '\n' +
      '· 기준연금액(월): ' + wonText(r.baseAmount) + ' · ' + r.tierLabel + '\n' +
      (r.couple ? '· 부부감액 각 ' + r.coupleReducePct + '% → 1인 ' + wonText(r.perPerson) + ' · 부부 합계 ' + wonText(r.household) + '\n' : '· 월 예상 금액: ' + wonText(r.household) + '\n') +
      '· 연간 환산: ' + wonText(r.annual);
    lastCard = {
      title: '기초연금 수급 자격·예상 연금액',
      subtitle: cond,
      headline: { label: r.couple ? '부부 합계 월 예상 기초연금' : '월 예상 기초연금', value: wonText(r.household),
        sub: '월 소득인정액 ' + wonText(r.recognized) + ' vs 선정기준액 ' + wonText(r.standard) + ' · ' + (r.eligible ? '수급 가능' : '선정기준액 초과') },
      rows: [
        { label: '월 소득평가액', value: wonText(r.incomeEval) },
        { label: '재산의 월 소득환산액', value: wonText(r.assetEval) },
        { label: '월 소득인정액', value: wonText(r.recognized) },
        { label: '선정기준액', value: wonText(r.standard) },
        { label: '기준연금액 (월)', value: wonText(r.baseAmount) },
        { label: r.couple ? '부부 감액 후 합계' : '월 예상 금액', value: wonText(r.household) }
      ],
      notes: [
        r.yearLabel + ' 기초연금법 제5조·보건복지부고시 제2026-156호 기준. 국민연금 연계감액·소득역전방지 감액은 별도입니다.',
        r.year === '2027' ? '2027년 4월~ 구간별 금액과 부부감액 10%는 기초연금법 개정안(본회의 전) 기준이며, 선정기준액은 2026년 값으로 판정했습니다.' : '2027년 1~3월은 기준연금액이 34만 9,700원으로 동결됩니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('bp-form');
    if (!form) return;

    ['bp-work', 'bp-other', 'bp-property', 'bp-finance', 'bp-debt', 'bp-car'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['bp-year-2026', 'bp-year-2027', 'bp-house-single', 'bp-house-couple', 'bp-region-metro', 'bp-region-city', 'bp-region-rural'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'basic-pension.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-basic-pension-' + SHARE.stamp() + '.png'; },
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
