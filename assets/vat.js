/* =========================================================
   부가가치세 — 일반과세자 vs 간이과세자 (vat.html)
   ---------------------------------------------------------
   2026년 기준(부가가치세법·시행령)
     · 일반과세자: 매출세액(공급가액 × 10%) − 매입세액(공급가액 × 10%)
       · 신용카드·현금영수증 매출 세액공제 1.3%(2027.12.31.까지, 연 1,000만 원 한도)
       · 매입세액이 크면 환급
     · 간이과세자: 직전 연도 공급대가 1억 400만 원 미만
       · 공급대가 × 업종별 부가가치율(15·20·25·30·40%) × 10%
         − 매입세금계산서 등 공급대가 × 0.5%
       · 공급대가 4,800만 원 미만 → 납부의무 면제
     · 공급가액/부가세 포함 금액 분리(÷1.1)
   계산은 calc-core.js 에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var TYPE_LABEL = { general: '일반과세자', simplified: '간이과세자' };

  /* ---------- 입력 읽기 ---------- */
  function readInput() {
    return {
      bizType: isChecked('vat-type-simplified') ? 'simplified' : 'general',
      amountMode: isChecked('vat-mode-total') ? 'total' : 'supply',
      sales: val('vat-sales'),
      industry: selected('vat-industry'),
      purchases: val('vat-purchase'),
      cardSales: val('vat-card'),
      cardEligible: isChecked('vat-card-eligible')
    };
  }

  function contextParams() {
    var r = last;
    return {
      type: r ? r.bizType : (isChecked('vat-type-simplified') ? 'simplified' : 'general'),
      mode: r ? r.amountMode : (isChecked('vat-mode-total') ? 'total' : 'supply'),
      sales: val('vat-sales'),
      industry: selected('vat-industry'),
      purchase: val('vat-purchase'),
      card: val('vat-card'),
      carduse: isChecked('vat-card-eligible') ? '1' : '0'
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.type === 'general' || q.type === 'simplified') {
      $('vat-type-general').checked = q.type === 'general';
      $('vat-type-simplified').checked = q.type === 'simplified';
      applied = true;
    }
    if (q.mode === 'supply' || q.mode === 'total') {
      $('vat-mode-supply').checked = q.mode === 'supply';
      $('vat-mode-total').checked = q.mode === 'total';
      applied = true;
    }
    if (q.sales != null && q.sales !== '' && $('vat-sales')) {
      var s = UI.parse(q.sales);
      if (s > 0) { $('vat-sales').value = UI.won(s); applied = true; }
    }
    if (q.industry != null && q.industry !== '' && $('vat-industry')) {
      var key = String(q.industry);
      var okKey = false;
      for (var i = 0; i < Calc.VAT_INDUSTRIES.length; i++) {
        if (Calc.VAT_INDUSTRIES[i].key === key) okKey = true;
      }
      if (okKey) { $('vat-industry').value = key; applied = true; }
    }
    if (q.purchase != null && q.purchase !== '' && $('vat-purchase')) {
      var p = UI.parse(q.purchase);
      if (p >= 0) { $('vat-purchase').value = UI.won(p); applied = true; }
    }
    if (q.card != null && q.card !== '' && $('vat-card')) {
      var c = UI.parse(q.card);
      if (c >= 0) { $('vat-card').value = UI.won(c); applied = true; }
    }
    if (q.carduse != null && q.carduse !== '' && $('vat-card-eligible')) {
      var u = String(q.carduse);
      $('vat-card-eligible').checked = !(u === '0' || u === 'no' || u === 'false');
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) out.supply = last.supply;
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }

  function row(label, value, opts) {
    opts = opts || {};
    var cls = opts.accent ? ' style="font-weight:750;color:var(--accent-dark)"'
      : (opts.bold ? ' style="font-weight:750"' : '');
    return '<tr><td>' + UI.escape(label) + '</td><td' + cls + '>' + UI.escape(value) + '</td></tr>';
  }

  function cmpCell(text, on) {
    return '<td' + (on ? ' style="font-weight:750;color:var(--accent-dark)"' : '') + '>' + UI.escape(text) + '</td>';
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

  function generalSideText(g) {
    return g.refund > 0 ? '환급 ' + wonText(g.refund) : wonText(g.tax);
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var typeLabel = TYPE_LABEL[r.bizType];
    var sel = r.bizType === 'general' ? r.general : r.simplified;
    var hero = r.bizType === 'general' ? generalSideText(r.general) : wonText(r.simplified.tax);
    var credit = r.bizType === 'general'
      ? r.general.inputVat + r.general.cardCredit
      : r.simplified.purchaseDeduction + r.simplified.cardCredit;
    var cond = typeLabel + ' · 매출 ' + (r.amountMode === 'total' ? '부가세 포함 ' : '공급가액 ') + wonText(r.salesInput) +
      ' · 매입(공급가액) ' + wonText(r.purchaseSupply) +
      ' · 업종 ' + r.industryLabel + '(' + r.valueRatePct + '%)' +
      ' · 카드·현금영수증 매출 ' + wonText(r.cardSales) + (r.cardEligible ? '' : ' (공제 미적용)');
    var winnerText = r.winner === 'tie'
      ? '두 유형 세액 같음'
      : (r.winner === 'general' ? '일반과세자가 ' : '간이과세자가 ') + wonText(r.diff) + ' 적음';

    lastSummary =
      '[세후지갑 부가가치세 계산기]\n' +
      '조건: ' + cond + '\n' +
      '· 공급가액 ' + wonText(r.supply) + ' + 매출 부가가치세 ' + wonText(r.salesVat) + ' = 공급대가 ' + wonText(r.total) + '\n' +
      '· ' + typeLabel + ' 예상 납부세액: ' + hero + ' (공급대가 대비 ' + UI.pct(sel.effectivePct, 2) + ')\n' +
      '· 일반과세자: ' + generalSideText(r.general) + ' · 간이과세자: ' + wonText(r.simplified.tax) +
      (r.simplified.exempt ? ' (납부의무 면제)' : '') + '\n' +
      '· 이 조건에서는 ' + winnerText + '\n' +
      '· 공제 합계: ' + wonText(credit);

    lastCard = {
      title: '부가가치세 계산',
      subtitle: cond + ' · 2026년 기준',
      headline: {
        label: typeLabel + ' 예상 납부 부가가치세',
        value: hero,
        sub: '공급대가 ' + wonText(r.total) + ' · 공급대가 대비 ' + UI.pct(sel.effectivePct, 2)
      },
      rows: [
        { label: '공급가액', value: wonText(r.supply) },
        { label: '매출 부가가치세 (10%)', value: wonText(r.salesVat) },
        { label: '공급대가 (부가세 포함)', value: wonText(r.total) },
        { label: '공제 합계', value: wonText(credit) },
        { label: '일반과세자', value: generalSideText(r.general) },
        { label: '간이과세자', value: wonText(r.simplified.tax) + (r.simplified.exempt ? ' (면제)' : '') }
      ],
      notes: [
        '2026년 부가가치세법·시행령(간이과세 기준 1억 400만 원·납부면제 4,800만 원·매입공제 0.5%) 기준 추정치입니다.',
        '신용카드·현금영수증 매출 세액공제는 2027년 12월 31일까지 1.3%(연 1,000만 원 한도)이며 대상 여부는 업종·규모에 따라 다릅니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 렌더 ---------- */
  function render() {
    var r = Calc.vatCalc(readInput());
    last = r;

    UI.text('vat-sales-hint', r.amountMode === 'total'
      ? '입력한 금액을 부가세 포함 금액(공급대가)으로 보고 ÷1.1로 공급가액과 부가가치세를 나눕니다.'
      : '입력한 금액을 공급가액(부가세 별도)으로 보고 부가가치세 10%를 더해 공급대가를 계산합니다.');

    var g = r.general;
    var s = r.simplified;
    var sel = r.bizType === 'general' ? g : s;
    var typeLabel = TYPE_LABEL[r.bizType];

    UI.text('out-vat-supply', wonText(r.supply));
    UI.text('out-vat-vat', wonText(r.salesVat));
    UI.text('out-vat-total', wonText(r.total));
    UI.text('out-vat-credit', wonText(r.bizType === 'general' ? g.inputVat + g.cardCredit : s.purchaseDeduction + s.cardCredit));
    UI.text('out-vat-effective', UI.pct(sel.effectivePct, 2));

    if (!r.valid) {
      UI.text('out-vat-tax', '—');
      UI.text('out-vat-badge', '—');
      UI.text('out-vat-sub', '연간 매출액을 입력하면 예상 부가가치세가 계산됩니다.');
      UI.text('vat-note', '연간 매출액을 입력하면 선택한 과세 유형의 예상 납부 부가가치세와 간이·일반 비교를 계산합니다.');
      UI.text('out-cmp-general', '—');
      UI.text('out-cmp-simplified', '—');
      UI.text('out-cmp-diff', '—');
      UI.text('out-cmp-general-rate', '');
      UI.text('out-cmp-simplified-rate', '');
      UI.text('out-cmp-verdict', '');
      UI.text('vat-compare-note', '매출액을 입력하면 같은 조건에서 간이과세자와 일반과세자의 세액을 나란히 비교합니다.');
      UI.html('vat-breakdown-body', '');
      UI.html('vat-compare-body', '');
      listWarnings('vat-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    /* 선택 유형 결과 */
    if (r.bizType === 'general') {
      UI.text('out-vat-tax', generalSideText(g));
      UI.text('out-vat-badge', g.refund > 0 ? '일반과세자 · 환급세액' : '일반과세자 · 납부세액');
      UI.text('out-vat-sub',
        '공급가액 ' + wonText(r.supply) + ' × 10% = 매출세액 ' + wonText(g.output) + ' − 매입세액 ' + wonText(g.inputVat) +
        (g.cardCredit > 0 ? ' − 카드 세액공제 ' + wonText(g.cardCredit) : '') +
        ' → ' + (g.refund > 0 ? '환급 ' + wonText(g.refund) : '납부 ' + wonText(g.tax)) +
        ' · 공급대가 대비 ' + UI.pct(g.effectivePct, 2));
      UI.text('vat-note',
        '일반과세자는 매출세액 ' + wonText(g.output) + '(공급가액 ' + wonText(r.supply) + ' × 10%)에서 매입세액 ' +
        wonText(g.inputVat) + '을 빼고' + (g.cardCredit > 0 ? ' 신용카드·현금영수증 세액공제 ' + wonText(g.cardCredit) + '을 더 빼' : '') +
        ' 납부세액 ' + wonText(g.tax) + '으로 계산했습니다.' +
        (g.refund > 0 ? ' 매입세액이 매출세액보다 많아 ' + wonText(g.refund) + '은 환급세액입니다.' : '') +
        ' 신용카드·현금영수증 매출 세액공제는 2027년 12월 31일까지 발급금액의 1.3%(연 1,000만 원 한도)이며 주로 소비자 대상 사업자에게 적용됩니다.');
    } else {
      UI.text('out-vat-tax', wonText(s.tax));
      UI.text('out-vat-badge', s.exempt ? '간이과세자 · 납부의무 면제' : (s.applicable ? '간이과세자 · 납부세액' : '간이과세자 · 기준 초과(참고)'));
      UI.text('out-vat-sub',
        '공급대가 ' + wonText(r.total) + ' × 부가가치율 ' + r.valueRatePct + '% × 10% = ' + wonText(s.output) +
        ' − 매입공제 ' + wonText(s.purchaseDeduction) +
        (s.cardCredit > 0 ? ' − 카드공제 ' + wonText(s.cardCredit) : '') +
        ' → ' + (s.exempt ? '납부의무 면제 0원' : '납부 ' + wonText(s.tax)) +
        ' · 공급대가 대비 ' + UI.pct(s.effectivePct, 2));
      UI.text('vat-note',
        '간이과세자는 공급대가 ' + wonText(r.total) + '에 업종별 부가가치율 ' + r.valueRatePct + '%(' + r.industryLabel + ')와 10%를 곱한 ' +
        wonText(s.output) + '에서 매입세금계산서 등 공급대가의 0.5%(' + wonText(s.purchaseDeduction) + ')' +
        (s.cardCredit > 0 ? '과 카드 세액공제 ' + wonText(s.cardCredit) : '') +
        '을 빼 ' + wonText(s.beforeExemption) + '이 계산됐습니다.' +
        (s.exempt ? ' 다만 공급대가가 4,800만 원 미만이라 납부의무가 면제되어 실제 납부세액은 0원입니다(신고 의무는 남습니다).' : '') +
        (!s.applicable ? ' 공급대가가 1억 400만 원 이상이라 간이과세 기준(직전 연도 공급대가 1억 400만 원 미만)을 넘습니다.' : ''));
    }

    /* 비교 카드 */
    UI.text('out-cmp-general', generalSideText(g));
    UI.text('out-cmp-simplified', wonText(s.tax) + (s.exempt ? ' (면제)' : ''));
    UI.text('out-cmp-diff', wonText(r.diff));
    UI.text('out-cmp-general-rate', '공급대가 대비 ' + UI.pct(g.effectivePct, 2) + ' · ' +
      (g.refund > 0 ? '환급세액 ' + wonText(g.refund) : '납부세액 ' + wonText(g.tax)));
    UI.text('out-cmp-simplified-rate', '공급대가 대비 ' + UI.pct(s.effectivePct, 2) + ' · ' +
      (s.exempt ? '납부의무 면제' : '납부세액 ' + wonText(s.tax)) + (s.applicable ? '' : ' · 기준 초과'));
    UI.text('out-cmp-verdict', r.winner === 'tie'
      ? '두 유형의 세액이 같습니다'
      : (r.winner === 'general' ? '일반과세자가 ' : '간이과세자가 ') + wonText(r.diff) + ' 적습니다');

    var noteParts = [];
    if (r.total >= r.simplifiedThreshold) {
      noteParts.push('연 매출(공급대가)이 1억 400만 원 이상이라 간이과세 기준(직전 연도 공급대가 1억 400만 원 미만)을 넘습니다. 이 경우 일반과세자로 계산해야 하며 간이과세 금액은 참고용입니다.');
    } else if (r.winner === 'simplified') {
      noteParts.push('이 조건에서는 간이과세자가 ' + wonText(r.diff) + ' 적습니다. 간이과세자는 매입세액 공제가 공급대가의 0.5%로 작아 매입이 많은 사업자는 일반과세자가 유리할 수 있고, 매입이 적고 소비자 대상 매출이 많은 소매·음식점업 등은 간이과세가 유리한 경우가 많습니다.');
    } else if (r.winner === 'general') {
      noteParts.push('이 조건에서는 일반과세자가 ' + wonText(r.diff) + ' 적습니다. 매입세액 공제(10%)가 커서 간이과세의 0.5% 공제보다 유리하기 때문입니다. 다만 직전 연도 공급대가 1억 400만 원 미만이고 간이과세 배제 업종·복식부기의무자 등에 해당하지 않아야 간이과세 적용 대상이 됩니다.');
    } else {
      noteParts.push('이 조건에서는 두 유형의 세액이 같습니다.');
    }
    noteParts.push('간이과세 여부는 직전 연도 공급대가 기준이며, 도매업·부동산매매업·전문직·복식부기의무자 등은 매출이 적어도 간이과세가 배제됩니다. 부동산임대업·과세유흥장소는 직전 연도 공급대가 4,800만 원 미만일 때만 간이과세 대상입니다.');
    UI.text('vat-compare-note', noteParts.join(' '));

    /* 비교 표 */
    var cmpRows = [
      ['과세표준', '공급가액 ' + wonText(r.supply), '공급대가 ' + wonText(r.total)],
      ['세율 구조', '매출 10% − 매입 10%', '업종별 부가가치율 ' + r.valueRatePct + '% × 10%'],
      ['매출세액', wonText(g.output), wonText(s.output)],
      ['매입 공제', '−' + wonText(g.inputVat) + ' (매입 공급가액 × 10%)', '−' + wonText(s.purchaseDeduction) + ' (매입 공급대가 × 0.5%)'],
      ['카드·현금영수증 공제', '−' + wonText(g.cardCredit), '−' + wonText(s.cardCredit)],
      ['납부세액', generalSideText(g), wonText(s.tax) + (s.exempt ? ' (납부의무 면제)' : '')],
      ['공급대가 대비 세부담률', UI.pct(g.effectivePct, 2), UI.pct(s.effectivePct, 2)]
    ];
    var cmpHtml = cmpRows.map(function (cells, idx) {
      var bold = idx >= 5 ? ' style="font-weight:750"' : '';
      return '<tr' + (idx === 5 ? ' class="is-highlight"' : '') + '><td>' + UI.escape(cells[0]) + '</td>' +
        cmpCell(cells[1], r.bizType === 'general') + cmpCell(cells[2], r.bizType === 'simplified') + '</tr>';
    }).join('');
    UI.html('vat-compare-body', cmpHtml);

    /* 계산 내역 (선택 유형) */
    var rows;
    if (r.bizType === 'general') {
      rows = [
        row('매출 공급가액', wonText(r.supply)),
        row('매출 부가가치세 (10%)', wonText(g.output)),
        row('매출 공급대가 (부가세 포함)', wonText(r.total)),
        row('매입세금계산서 공급가액', wonText(r.purchaseSupply)),
        row('매입세액 공제 (10%)', '−' + wonText(g.inputVat)),
        row('납부세액 (매출세액 − 매입세액)', wonText(Math.max(0, g.output - g.inputVat))),
        row('신용카드·현금영수증 세액공제 (1.3% · 연 1,000만 원 한도)', '−' + wonText(g.cardCredit)),
        row('예상 납부세액', g.refund > 0 ? '0원 (환급 ' + wonText(g.refund) + ')' : wonText(g.tax), { accent: true }),
        row('공급대가 대비 세부담률', UI.pct(g.effectivePct, 2))
      ];
    } else {
      rows = [
        row('공급대가 (과세표준)', wonText(r.total)),
        row('업종', r.industryLabel),
        row('업종별 부가가치율', r.valueRatePct + '%'),
        row('매출세액 (공급대가 × 부가가치율 × 10%)', wonText(s.output)),
        row('매입세금계산서 등 공급대가', wonText(r.purchaseTotal)),
        row('매입세금계산서 공제 (공급대가 × 0.5%)', '−' + wonText(s.purchaseDeduction)),
        row('신용카드·현금영수증 공제 (영수증 발급 대상 · 1.3%)', '−' + wonText(s.cardCredit)),
        row('납부세액 (면제 전)', wonText(s.beforeExemption)),
        row('납부의무 면제 (공급대가 4,800만 원 미만)', s.exempt ? '면제 → 0원' : '해당 없음'),
        row('간이과세 기준 (직전 연도 공급대가 1억 400만 원 미만)', s.applicable ? '충족' : '초과 (일반과세자 전환 대상)'),
        row('예상 납부세액', wonText(s.tax), { accent: true }),
        row('공급대가 대비 세부담률', UI.pct(s.effectivePct, 2))
      ];
    }
    UI.html('vat-breakdown-body', rows.join(''));

    listWarnings('vat-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('vat-form')) return;

    ['vat-sales', 'vat-purchase', 'vat-card'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var form = $('vat-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['vat-type-general', 'vat-type-simplified', 'vat-mode-supply', 'vat-mode-total', 'vat-card-eligible'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });
    var ind = $('vat-industry');
    if (ind) ind.addEventListener('change', render);

    if (SHARE) {
      SHARE.init({
        page: 'vat.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-vat-' + SHARE.stamp() + '.png'; },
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
