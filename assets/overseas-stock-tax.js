/* =========================================================
   해외주식 양도소득세 · 연말 손익통산 절세 계산기 (overseas-stock-tax.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.overseasStockTaxCalc 하나로만 합니다.
   실현 손익(종목 3개) + 보유 평가손익(종목 3개) → 기본공제 250만 원,
   소득세 20% + 지방소득세 2% = 22%, 손익통산 후 절감 세액,
   세금 0원(공제 한도) 맞춤 매도 비율·매도 금액 역산.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function raw(id) { return $(id) ? String($(id).value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readInput() {
    return {
      fx: val('os-fx'),
      deduct: val('os-deduct'),
      domestic: val('os-domestic'),
      r1n: raw('os-r1-name'), r1: val('os-r1-pnl'),
      r2n: raw('os-r2-name'), r2: val('os-r2-pnl'),
      r3n: raw('os-r3-name'), r3: val('os-r3-pnl'),
      h1n: raw('os-h1-name'), h1v: val('os-h1-value'), h1p: val('os-h1-pnl'), h1s: val('os-h1-sell'),
      h2n: raw('os-h2-name'), h2v: val('os-h2-value'), h2p: val('os-h2-pnl'), h2s: val('os-h2-sell'),
      h3n: raw('os-h3-name'), h3v: val('os-h3-value'), h3p: val('os-h3-pnl'), h3s: val('os-h3-sell')
    };
  }

  function contextParams() {
    return {
      fx: String(val('os-fx')),
      deduct: String(val('os-deduct')),
      domestic: String(val('os-domestic')),
      r1: String(val('os-r1-pnl')), r2: String(val('os-r2-pnl')), r3: String(val('os-r3-pnl')),
      r1n: raw('os-r1-name'), r2n: raw('os-r2-name'), r3n: raw('os-r3-name'),
      h1v: String(val('os-h1-value')), h1p: String(val('os-h1-pnl')), h1s: String(val('os-h1-sell')),
      h2v: String(val('os-h2-value')), h2p: String(val('os-h2-pnl')), h2s: String(val('os-h2-sell')),
      h3v: String(val('os-h3-value')), h3p: String(val('os-h3-pnl')), h3s: String(val('os-h3-sell')),
      h1n: raw('os-h1-name'), h2n: raw('os-h2-name'), h3n: raw('os-h3-name')
    };
  }

  var AMOUNT_KEYS = [
    ['fx', 'os-fx', 100, 10000],
    ['deduct', 'os-deduct', 0, 10000000],
    ['domestic', 'os-domestic', -1000000000000, 1000000000000],
    ['r1', 'os-r1-pnl', -1000000000000, 1000000000000],
    ['r2', 'os-r2-pnl', -1000000000000, 1000000000000],
    ['r3', 'os-r3-pnl', -1000000000000, 1000000000000],
    ['h1v', 'os-h1-value', 0, 1000000000000],
    ['h1p', 'os-h1-pnl', -1000000000000, 1000000000000],
    ['h2v', 'os-h2-value', 0, 1000000000000],
    ['h2p', 'os-h2-pnl', -1000000000000, 1000000000000],
    ['h3v', 'os-h3-value', 0, 1000000000000],
    ['h3p', 'os-h3-pnl', -1000000000000, 1000000000000]
  ];
  var SELL_KEYS = [['h1s', 'os-h1-sell'], ['h2s', 'os-h2-sell'], ['h3s', 'os-h3-sell']];
  var NAME_KEYS = [
    ['r1n', 'os-r1-name'], ['r2n', 'os-r2-name'], ['r3n', 'os-r3-name'],
    ['h1n', 'os-h1-name'], ['h2n', 'os-h2-name'], ['h3n', 'os-h3-name']
  ];

  function applyParams(q) {
    var applied = false;
    for (var i = 0; i < AMOUNT_KEYS.length; i++) {
      var k = AMOUNT_KEYS[i][0], id = AMOUNT_KEYS[i][1], lo = AMOUNT_KEYS[i][2], hi = AMOUNT_KEYS[i][3];
      if (q[k] != null && q[k] !== '') {
        var v = UI.parse(q[k]);
        if (isFinite(v) && v >= lo && v <= hi && $(id)) { $(id).value = UI.won(v); applied = true; }
      }
    }
    for (var j = 0; j < SELL_KEYS.length; j++) {
      var sk = SELL_KEYS[j][0], sid = SELL_KEYS[j][1];
      if (q[sk] != null && q[sk] !== '') {
        var sv = UI.parse(q[sk]);
        if (isFinite(sv) && sv >= 0 && sv <= 100 && $(sid)) { $(sid).value = String(sv); applied = true; }
      }
    }
    for (var n = 0; n < NAME_KEYS.length; n++) {
      var nk = NAME_KEYS[n][0], nid = NAME_KEYS[n][1];
      if (q[nk] != null && $(nid)) { $(nid).value = String(q[nk]).slice(0, 24); applied = true; }
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.fx = String(last.fx);
      out.deduct = String(last.deduct);
      out.netRealized = String(last.netRealized);
      out.taxableAfter = String(last.taxableAfter);
      out.taxAfter = String(last.taxAfter);
      out.requiredLoss = String(last.requiredLoss);
      out.r1 = String(last.realizedRows[0].pnl);
      out.r2 = String(last.realizedRows[1].pnl);
      out.r3 = String(last.realizedRows[2].pnl);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function usdText(n) { return (n < 0 ? '-$' : '$') + UI.won(Math.abs(n)); }
  function signedWon(n) { return (n < 0 ? '-' : '+') + UI.won(Math.abs(n)) + '원'; }
  function signedPnl(n) { return (n < 0 ? '-' : n > 0 ? '+' : '') + UI.won(Math.abs(n)) + '원'; }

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
    var el = $('out-os-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.verdictKey === 'good' || r.verdictKey === 'safe') el.classList.add('badge--safe');
        else if (r.verdictKey === 'warn') el.classList.add('badge--warn');
        else if (r.verdictKey === 'over') el.classList.add('badge--over');
      }
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function allocList(r) {
    var parts = [];
    for (var i = 0; i < r.alloc.length; i++) {
      var a = r.alloc[i];
      if (a.needed && a.lossAbs > 0) {
        parts.push(a.name + ' ' + UI.pct(a.ratioPct, 1) + ' (매도 금액 ' + wonText(a.saleAmount) + ', 약 ' + usdText(a.saleUsd) + ')');
      }
    }
    return parts.join(', ');
  }

  function buildNote(r) {
    var parts = [];
    parts.push('올해 실현 손익 합계는 ' + signedPnl(r.netRealized) + (Math.abs(r.domestic) > 0 ? '(국내 과세 주식 포함)' : '') +
      '으로, 기본공제 ' + wonText(r.deduct) + '을 빼면 과세표준 ' + wonText(r.taxableBefore) +
      ', 양도소득세 ' + wonText(r.taxBefore) + '(소득세 20% + 지방소득세 2%)입니다.');
    if (r.harvestPnl !== 0) {
      parts.push('보유 종목을 입력한 매도 비율로 실현해 손익 ' + signedPnl(r.harvestPnl) + '을 통산하면 과세표준이 ' +
        wonText(r.taxableAfter) + ', 양도소득세가 ' + wonText(r.taxAfter) + '로 바뀌어 ' + wonText(r.saving) + '을 아낍니다.');
    } else {
      parts.push('아직 매도 비율을 넣지 않아 손익통산 전 세액 ' + wonText(r.taxBefore) + '이 그대로 확정됩니다.');
    }
    if (r.requiredLoss <= 0) {
      parts.push('이미 기본공제 한도 안이라 세금이 0원입니다. 남은 공제는 다음 해로 넘어가지 않습니다.');
    } else if (r.feasible) {
      parts.push('세금 0원(기본공제 250만 원)까지 필요한 추가 손실은 ' + wonText(r.requiredLoss) + '이고, 보유 평가손실 ' +
        wonText(r.availableLoss) + '으로 충분합니다. ' + allocList(r) + ' 매도하면 세금이 0원이 됩니다.');
    } else {
      parts.push('세금 0원까지 필요한 추가 손실은 ' + wonText(r.requiredLoss) + '인데 보유 평가손실은 ' + wonText(r.availableLoss) +
        '으로 ' + wonText(r.shortfall) + ' 부족합니다. 국내 과세 주식(대주주·비상장) 손실이나 다른 해외주식 손실을 함께 검토하세요.');
    }
    parts.push('환율 ' + UI.won(r.fx) + '원/달러 기준 참고 환산이며, 양도 시기는 결제일 기준(미국 T+1·일본·홍콩 T+2)으로 12월 30일(수)~29일(화)까지 체결돼야 2026년 귀속입니다.');
    return parts.join(' ');
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '실현 손익 ' + signedPnl(r.netRealized) + ' · 기본공제 ' + wonText(r.deduct) +
      ' · 매도 후 세액 ' + wonText(r.taxAfter) + ' · 환율 ' + UI.won(r.fx) + '원/달러';
    lastSummary =
      '[세후지갑 해외주식 양도소득세 · 연말 손익통산]\n' +
      '조건: ' + cond + '\n' +
      '· 지금 확정 양도소득세(매도 전): ' + wonText(r.taxBefore) + '\n' +
      '· 매도 후 양도소득세: ' + wonText(r.taxAfter) + ' (절감 ' + signedWon(r.saving) + ')\n' +
      '· 매도 후 양도소득금액: ' + signedPnl(r.netAfter) + ' · 과세표준 ' + wonText(r.taxableAfter) + '\n' +
      '· 세금 0까지 필요 손실(역산): ' + wonText(r.requiredLoss) + ' · 보유 평가손실 ' + wonText(r.availableLoss) + '\n' +
      '· 최대 절세 가능액: ' + wonText(r.maxSaving);

    lastCard = {
      title: '해외주식 양도소득세 · 연말 손익통산',
      subtitle: cond,
      headline: {
        label: '매도 후 예상 양도소득세',
        value: wonText(r.taxAfter),
        sub: '지금 확정 ' + wonText(r.taxBefore) + ' → ' + wonText(r.taxAfter) + ' · 절세 ' + signedWon(r.saving)
      },
      rows: [
        { label: '지금 확정 양도소득세 (매도 전)', value: wonText(r.taxBefore) },
        { label: '매도 후 과세표준', value: wonText(r.taxableAfter) },
        { label: '절감 세액', value: signedWon(r.saving) },
        { label: '세금 0까지 필요 손실 (역산)', value: wonText(r.requiredLoss) },
        { label: '보유 평가손실 합계', value: wonText(r.availableLoss) },
        { label: '최대 절세 가능액', value: wonText(r.maxSaving) }
      ],
      notes: [
        '소득세 20% + 지방소득세 2% = 22%, 양도소득 기본공제 연 250만 원(소득세법 제103조·제104조). 금융투자소득세 폐지 반영.',
        '양도 시기는 결제일 기준(소득세법 제98조)입니다. 12월 말 거래는 결제일이 다음 해로 넘어가지 않도록 증권사 공지를 확인하세요.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 표 ---------- */
  function realizedBodyHtml(r) {
    function row(label, name, pnl, usd, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(name) + '</td><td>' +
        UI.escape(signedPnl(pnl)) + '</td><td>' + UI.escape(usd) + '</td></tr>';
    }
    var out = [];
    for (var i = 0; i < r.realizedRows.length; i++) {
      out.push(row('실현', r.realizedRows[i].name, r.realizedRows[i].pnl, usdText(r.realizedRows[i].usd)));
    }
    if (r.domestic !== 0) out.push(row('실현', '국내 과세 주식(대주주·비상장)', r.domestic, usdText(Math.round(r.domestic / r.fx))));
    out.push(row('합계', '실현 손익 합계', r.netRealized, usdText(r.usdNetRealized), 'is-highlight'));
    return out.join('');
  }

  function holdingsBodyHtml(r) {
    function row(h, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(h.name) + '</td><td>' + UI.escape(wonText(h.value)) +
        '</td><td>' + UI.escape(signedPnl(h.pnl)) + '</td><td>' + UI.escape(h.sellPct + '%') + '</td><td>' + UI.escape(wonText(h.soldAmount)) +
        '</td><td>' + UI.escape(signedPnl(h.soldPnl)) + '</td></tr>';
    }
    var out = [];
    for (var i = 0; i < r.holdingRows.length; i++) out.push(row(r.holdingRows[i], ''));
    out.push('<tr class="is-highlight"><td>매도 실현 합계</td><td>—</td><td>' + UI.escape(signedPnl(r.totalUnrealized)) + '</td><td>—</td><td>—</td><td>' +
      UI.escape(signedPnl(r.harvestPnl)) + '</td></tr>');
    return out.join('');
  }

  function scenarioBodyHtml(r) {
    function row(label, net, taxable, tax, saving, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(signedPnl(net)) + '</td><td>' +
        UI.escape(wonText(taxable)) + '</td><td>' + UI.escape(wonText(tax)) + '</td><td>' + UI.escape(saving == null ? '—' : (saving === 0 ? '0원' : signedPnl(saving))) + '</td></tr>';
    }
    var out = [];
    out.push(row('지금 확정 (매도 전)', r.netRealized, r.taxableBefore, r.taxBefore, null, ''));
    out.push(row('입력한 비율로 매도 후', r.netAfter, r.taxableAfter, r.taxAfter, r.saving, 'is-highlight'));
    out.push(row('손실 종목 전부 매도', r.netAll, r.taxableAll, r.taxAll, r.savingAll, ''));
    out.push(row('세금 0 맞춤 (역산)', r.targetNet, r.taxableTarget, r.taxTarget, r.maxSaving, ''));
    return out.join('');
  }

  function allocBodyHtml(r) {
    var html = [];
    var any = false;
    for (var i = 0; i < r.alloc.length; i++) {
      var a = r.alloc[i];
      if (!(a.lossAbs > 0)) continue;
      any = true;
      var cls = a.needed ? ' class="is-highlight"' : '';
      html.push('<tr' + cls + '><td>' + UI.escape(a.name) + '</td><td>' + UI.escape(wonText(a.lossAbs)) + '</td><td>' +
        UI.escape(a.needed ? wonText(a.take) : '0원') + '</td><td>' + UI.escape(a.needed ? UI.pct(a.ratioPct, 1) : '0%') + '</td><td>' +
        UI.escape(a.needed ? wonText(a.saleAmount) : '0원') + '</td><td>' + UI.escape(a.needed ? usdText(a.saleUsd) : '$0') + '</td></tr>');
    }
    if (!any) {
      html.push('<tr><td colspan="6">보유 손실 종목이 없어 역산할 손실이 없습니다. 평가손실 종목을 추가하면 매도 비율과 매도 금액을 계산합니다.</td></tr>');
    }
    return html.join('');
  }

  function allocNoteText(r) {
    if (r.requiredLoss <= 0) {
      return '이미 과세표준이 0원(기본공제 한도 이내)이라 추가로 매도할 손실이 없습니다.';
    }
    if (r.feasible) {
      return '세금 0원까지 손실 ' + wonText(r.requiredLoss) + '을 더 실현해야 하고, 보유 평가손실 ' + wonText(r.availableLoss) +
        ' 중 ' + wonText(r.requiredLoss) + '을 앞 종목부터 채웠습니다. 매도 비율·매도 금액(환율 ' + UI.won(r.fx) + '원/달러)은 참고값입니다.';
    }
    return '세금 0원까지 손실 ' + wonText(r.requiredLoss) + '이 필요한데 보유 평가손실은 ' + wonText(r.availableLoss) + '으로 ' +
      wonText(r.shortfall) + ' 부족합니다. 아래 표는 보유 손실 종목을 전부(100%) 매도하는 기준입니다.';
  }

  function applyModeUi() {
    return null;
  }

  function clearOutputs() {
    UI.text('out-os-hero-label', '매도 후 예상 양도소득세');
    UI.text('out-os-hero', '—');
    UI.text('out-os-hero-sub', '종목별 실현 손익·보유 평가손익을 넣으면 양도소득세와 손익통산 절세액, 세금 0까지 필요한 매도 금액을 계산합니다.');
    ['out-os-tax-before', 'out-os-tax-after', 'out-os-saving', 'out-os-required-loss',
      'out-os-net-after', 'out-os-taxable-after', 'out-os-available-loss', 'out-os-max-saving'
    ].forEach(function (id) { UI.text(id, '—'); });
    UI.html('os-realized-body', '');
    UI.html('os-holdings-body', '');
    UI.html('os-scenario-body', '');
    UI.html('os-alloc-body', '');
    UI.text('os-alloc-note', '');
    UI.text('os-note', '종목별 실현 손익이나 보유 평가손익을 넣으면 지금 확정되는 양도소득세와 손익통산 후 절감 세액을 바로 계산합니다.');
  }

  function render() {
    var input = readInput();
    var r = Calc.overseasStockTaxCalc(input);
    last = r;
    applyModeUi();

    setVerdictBadge(r);

    if (!r.valid) {
      clearOutputs();
      listWarnings('os-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-os-hero-label', '매도 후 예상 양도소득세');
    UI.text('out-os-hero', wonText(r.taxAfter));
    UI.text('out-os-hero-sub', '지금 확정 ' + wonText(r.taxBefore) + ' → 매도 후 ' + wonText(r.taxAfter) +
      ' · 절감 ' + signedWon(r.saving) + ' · 세금 0까지 필요 손실 ' + wonText(r.requiredLoss));
    UI.text('out-os-tax-before', wonText(r.taxBefore));
    UI.text('out-os-tax-after', wonText(r.taxAfter));
    UI.text('out-os-saving', signedWon(r.saving));
    UI.text('out-os-required-loss', r.requiredLoss > 0 ? wonText(r.requiredLoss) : '0원 (한도 이내)');
    UI.text('out-os-net-after', signedPnl(r.netAfter));
    UI.text('out-os-taxable-after', wonText(r.taxableAfter));
    UI.text('out-os-available-loss', wonText(r.availableLoss));
    UI.text('out-os-max-saving', wonText(r.maxSaving));

    UI.html('os-realized-body', realizedBodyHtml(r));
    UI.html('os-holdings-body', holdingsBodyHtml(r));
    UI.html('os-scenario-body', scenarioBodyHtml(r));
    UI.html('os-alloc-body', allocBodyHtml(r));
    UI.text('os-alloc-note', allocNoteText(r));
    UI.text('os-note', buildNote(r));
    listWarnings('os-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('os-form')) return;

    ['os-fx', 'os-deduct', 'os-domestic', 'os-r1-pnl', 'os-r2-pnl', 'os-r3-pnl',
      'os-h1-value', 'os-h1-pnl', 'os-h2-value', 'os-h2-pnl', 'os-h3-value', 'os-h3-pnl'
    ].forEach(function (id) { UI.bindNumberInput($(id), render); });
    ['os-h1-sell', 'os-h2-sell', 'os-h3-sell'].forEach(function (id) { UI.bindDecimalInput($(id), render); });

    var form = $('os-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    var btnAll = $('os-btn-all');
    if (btnAll) {
      btnAll.addEventListener('click', function () {
        var r0 = Calc.overseasStockTaxCalc(readInput());
        for (var i = 0; i < r0.holdingRows.length; i++) {
          var sid = 'os-h' + (i + 1) + '-sell';
          if ($(sid)) $(sid).value = r0.holdingRows[i].pnl < 0 ? '100' : '0';
        }
        render();
      });
    }
    var btnTarget = $('os-btn-target');
    if (btnTarget) {
      btnTarget.addEventListener('click', function () {
        var r0 = Calc.overseasStockTaxCalc(readInput());
        for (var i = 0; i < r0.holdingRows.length; i++) {
          var sid = 'os-h' + (i + 1) + '-sell';
          var a = r0.alloc[i];
          if (!$(sid)) continue;
          if (a && a.needed && a.lossAbs > 0) $(sid).value = String(Math.round(a.ratioPct * 10) / 10);
          else $(sid).value = '0';
        }
        render();
      });
    }

    if (SHARE) {
      SHARE.init({
        page: 'overseas-stock-tax.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-overseas-stock-tax-' + SHARE.stamp() + '.png'; },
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
