/* =========================================================
   가상자산(코인) 양도소득세 계산기 (crypto-tax.html) — 34차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.cryptoTaxCalc 로만 합니다.
   - 소득세법 일부개정법률(법률 제22151호, 2026-12-22 공포) · 지방세법 일부개정(법률 제22177호, 2026-12-31 공포):
     가상자산소득 과세 시행일 2027-01-01 → 2029-01-01 (부칙 제1조 제2호)
   - 가상자산소득은 기타소득 분리과세 — 소득세 20%(제64조의3②) + 지방소득세 2%(지방세법 제93조⑱)
   - 기본공제·과세최저한 연 250만 원(제64조의3②·제84조 제3호)
   - 2029-01-01 전 보유분 취득가액 = 2028-12-31 시가와 실제 취득가액 중 큰 금액(제37조⑤)
   - 2029-01-01 이후 취득분 확인 곤란 시 양도가액의 50% 필요경비 의제(제37조⑥·시행령 제88조⑤)
   - 가상자산결손금 3년 이월공제(제46조의3 신설, 2029-01-01 이후 개시 과세기간 결손금부터)
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function strVal(id) { return $(id) ? String($(id).value == null ? '' : $(id).value) : ''; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var PRESET_BUTTONS = [
    ['ct-preset-basic', 'basic'],
    ['ct-preset-high', 'high'],
    ['ct-preset-loss', 'loss'],
    ['ct-preset-before', 'before']
  ];

  function validYear(v) {
    var y = Math.round(UI.parse(String(v == null ? '' : v)));
    return (y >= Calc.CRYPTO_TAX.minYear && y <= Calc.CRYPTO_TAX.maxYear) ? String(y) : String(Calc.CRYPTO_TAX.enforceYear);
  }
  function validHold(v) { return v === 'before' ? 'before' : 'after'; }
  function validMethod(v) { return v === 'deemed50' ? 'deemed50' : 'actual'; }

  function currentInput() {
    return {
      year: strVal('ct-year'),
      hold: strVal('ct-hold'),
      method: strVal('ct-method'),
      proceeds: val('ct-proceeds'),
      rent: val('ct-rent'),
      cost: val('ct-cost'),
      market: val('ct-market'),
      fees: val('ct-fees'),
      carryLoss: val('ct-loss')
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      y: validYear(i.year),
      hold: validHold(i.hold),
      method: validMethod(i.method),
      p: String(Math.round(i.proceeds)),
      rent: String(Math.round(i.rent)),
      cost: String(Math.round(i.cost)),
      mkt: String(Math.round(i.market)),
      fee: String(Math.round(i.fees)),
      loss: String(Math.round(i.carryLoss))
    };
  }

  function setNum(id, v) { if ($(id) && isFinite(v) && v >= 0) $(id).value = UI.won(v); }

  function applyParams(q) {
    var applied = false;
    if (q.y != null && q.y !== '' && $('ct-year')) {
      var y = Math.round(UI.parse(q.y));
      if (y >= Calc.CRYPTO_TAX.minYear && y <= Calc.CRYPTO_TAX.maxYear) { $('ct-year').value = String(y); applied = true; }
    }
    if (q.hold === 'after' || q.hold === 'before') { if ($('ct-hold')) $('ct-hold').value = q.hold; applied = true; }
    if (q.method === 'actual' || q.method === 'deemed50') { if ($('ct-method')) $('ct-method').value = q.method; applied = true; }
    if (q.p != null && q.p !== '') { var p = UI.parse(q.p); if (isFinite(p) && p >= 0) { setNum('ct-proceeds', p); applied = true; } }
    if (q.rent != null && q.rent !== '') { var r = UI.parse(q.rent); if (isFinite(r) && r >= 0) { setNum('ct-rent', r); applied = true; } }
    if (q.cost != null && q.cost !== '') { var c = UI.parse(q.cost); if (isFinite(c) && c >= 0) { setNum('ct-cost', c); applied = true; } }
    if (q.mkt != null && q.mkt !== '') { var m = UI.parse(q.mkt); if (isFinite(m) && m >= 0) { setNum('ct-market', m); applied = true; } }
    if (q.fee != null && q.fee !== '') { var f = UI.parse(q.fee); if (isFinite(f) && f >= 0) { setNum('ct-fees', f); applied = true; } }
    if (q.loss != null && q.loss !== '') { var l = UI.parse(q.loss); if (isFinite(l) && l >= 0) { setNum('ct-loss', l); applied = true; } }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function rateText(n) { return Calc.cryptoRateTextOf(n); }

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
      if (r) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : (r.verdictKey === 'over' ? 'badge--over' : 'badge--warn'));
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function heroLabelOf(r) {
    if (!r.valid) return '예상 세금';
    if (!r.taxed) return '예상 세금 (' + r.year + '년 양도분 · 과세 없음)';
    if (r.income < 0) return '예상 세금 (가상자산결손금 · 이월 가능)';
    return '예상 세금 (소득세 + 지방소득세)';
  }

  function heroValueOf(r) {
    if (!r.valid) return '—';
    return wonText(r.totalTax);
  }

  function heroSubOf(r) {
    if (!r.valid) return '양도가액을 입력하면 바로 계산합니다.';
    if (!r.taxed) {
      return '2029년 1월 1일 시행 후 같은 소득이면 ' + wonText(r.hypotheticalTax);
    }
    if (r.income < 0) {
      return '가상자산결손금 ' + wonText(r.currentLoss) + ' · 다음 과세기간부터 3년간 이월 공제(신고 필요)';
    }
    return '가상자산소득금액 ' + wonText(r.income) + ' · 실효세율 ' + rateText(r.effectiveRate) + ' · 세후 ' + wonText(r.afterTax);
  }

  function gainRows(r) {
    var out = [], i, t;
    for (i = 0; i < r.gainTable.length; i++) {
      t = r.gainTable[i];
      out.push('<tr' + (t.isCurrent ? ' class="is-highlight"' : '') + '><td class="is-num">' + wonText(t.gain) + '</td>' +
        '<td class="is-num">' + wonText(t.base) + '</td>' +
        '<td class="is-num">' + wonText(t.incomeTax) + '</td>' +
        '<td class="is-num">' + wonText(t.localTax) + '</td>' +
        '<td class="is-num">' + wonText(t.total) + '</td>' +
        '<td class="is-num">' + rateText(t.effectiveRate) + '</td></tr>');
    }
    return out.join('');
  }

  function ruleTextOf(r) {
    if (r.method === 'deemed50') return '필요경비 의제 50% (양도가액 ' + UI.won(r.proceeds) + '원 × 50% = ' + wonText(r.costBasis) + ', 부대비용 불인정)';
    if (r.hold === 'before') {
      if (r.costRule === 'market') return '의제취득가액 = 2028-12-31 시가 ' + wonText(r.market) + ' > 실제 취득가액 ' + wonText(r.cost) + ' → ' + wonText(r.costBasis);
      return '의제취득가액 = max(2028-12-31 시가 ' + wonText(r.market) + ', 실제 취득가액 ' + wonText(r.cost) + ') → 실제 취득가액 ' + wonText(r.costBasis);
    }
    return '실제 취득가액 ' + wonText(r.costBasis);
  }

  function noteTextOf(r) {
    var basis = '근거: 소득세법 제21조·제37조·제46조의3·제64조의3·제84조(법률 제22151호, 2026-12-22 공포), 지방세법 제93조⑱(법률 제22177호, 2026-12-31 공포) — 2029-01-01 시행 · 2027-01-02 기준 참고용 추정치입니다.';
    if (!r.valid) {
      return '양도가액을 입력하면 2029년 시행 소득세법 기준으로 가상자산 양도소득세를 계산합니다. · ' + basis;
    }
    if (!r.taxed) {
      return r.year + '년 양도·대여분은 2029년 1월 1일 시행 전이라 과세 대상이 아닙니다(세금 0원). 2029년 시행 후 같은 가상자산소득금액 ' + wonText(r.income) + '이면 세금은 ' + wonText(r.hypotheticalTax) + '입니다. · ' + basis;
    }
    var s = '';
    s += '총수입금액 ' + wonText(r.gross);
    if (r.rent > 0) s += '(양도 ' + wonText(r.proceeds) + ' + 대여 ' + wonText(r.rent) + ')';
    s += ' − 필요경비 ' + wonText(r.expense) + '(' + ruleTextOf(r) + (r.feesAllowed > 0 ? ' + 부대비용 ' + wonText(r.feesAllowed) : '') + ') = 가상자산소득금액 ' + wonText(r.income) + ' · ';
    if (r.income < 0) {
      s += '가상자산결손금 ' + wonText(r.currentLoss) + '은 다음 과세기간부터 3년간 이월 공제할 수 있습니다(신고 필요) · ';
    } else {
      if (r.carryUsed > 0) s += '이월결손금 ' + wonText(r.carryUsed) + ' 공제 → ' + wonText(r.afterCarry) + ' · ';
      s += '기본공제 250만 원 공제 후 과세표준 ' + wonText(r.taxableBase) + ' · ';
      s += '소득세 20% ' + wonText(r.incomeTax) + ' + 지방소득세 2% ' + wonText(r.localTax) + ' = 총 세금 ' + wonText(r.totalTax) + ' · 실효세율 ' + rateText(r.effectiveRate) + ' · 세후 ' + wonText(r.afterTax) + ' · ';
    }
    return s + basis;
  }

  function syncFields(r) {
    UI.show('ct-market-wrap', r.hold === 'before');
    UI.show('ct-method-wrap', r.hold === 'after');
    var showCost = r.method !== 'deemed50';
    UI.show('ct-cost-wrap', showCost);
    UI.show('ct-fees-wrap', showCost);
  }

  function render() {
    var r = Calc.cryptoTaxCalc(currentInput());
    last = r;
    syncFields(r);
    setBadge('out-ct-verdict', r);
    UI.text('out-ct-hero-label', heroLabelOf(r));
    UI.text('out-ct-hero', heroValueOf(r));
    UI.text('out-ct-hero-sub', heroSubOf(r));
    UI.text('out-ct-gross', r.valid ? wonText(r.gross) : '—');
    UI.text('out-ct-expense', r.valid ? wonText(r.expense) : '—');
    UI.text('out-ct-income', r.valid ? wonText(r.income) : '—');
    UI.text('out-ct-carry-used', r.valid ? wonText(r.carryUsed) : '—');
    UI.text('out-ct-base', r.valid ? wonText(r.taxableBase) : '—');
    UI.text('out-ct-income-tax', r.valid ? wonText(r.incomeTax) : '—');
    UI.text('out-ct-local-tax', r.valid ? wonText(r.localTax) : '—');
    UI.text('out-ct-eff', r.valid ? rateText(r.effectiveRate) : '—');
    UI.text('out-ct-total', r.valid ? wonText(r.totalTax) : '—');
    UI.html('ct-gain-body', gainRows(r));
    UI.text('out-ct-note', noteTextOf(r));
    listWarnings('ct-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.year + '년 양도분 · ' + (r.hold === 'before' ? '2029년 1월 1일 전 보유(2028-12-31 시가 의제)' : '2029년 1월 1일 이후 취득') +
      (r.method === 'deemed50' ? ' · 취득가액 50% 의제' : '');
    lastSummary =
      '[세후지갑 가상자산 양도소득세]\n' +
      '조건: ' + cond + ' · 양도가액 ' + wonText(r.proceeds) + (r.rent > 0 ? ' + 대여료 ' + wonText(r.rent) : '') +
      ' · 취득가액 ' + wonText(r.costBasis) + (r.feesAllowed > 0 ? ' + 부대비용 ' + wonText(r.feesAllowed) : '') +
      (r.carryLoss > 0 ? ' · 이월결손금 ' + wonText(r.carryLoss) : '') + '\n' +
      '· 가상자산소득금액: ' + wonText(r.income) + (r.taxed ? '' : ' (2029년 시행 전 · 과세 없음)') + '\n' +
      '· 이월결손금 공제 후 ' + wonText(r.afterCarry) + ' → 250만 원 공제 후 과세표준 ' + wonText(r.taxableBase) + '\n' +
      '· 세금: ' + wonText(r.totalTax) + ' (소득세 ' + wonText(r.incomeTax) + ' + 지방소득세 ' + wonText(r.localTax) + ') · 실효세율 ' + rateText(r.effectiveRate) + '\n' +
      '· 근거: 소득세법 제64조의3·제84조·제46조의3(법률 제22151호, 2026-12-22 공포 · 2029-01-01 시행) · 지방세법 제93조⑱(법률 제22177호, 2026-12-31 공포 · 2029-01-01 시행)';
    lastCard = {
      title: '가상자산 양도소득세',
      subtitle: cond,
      headline: { label: heroLabelOf(r), value: heroValueOf(r), sub: heroSubOf(r) },
      rows: [
        { label: '가상자산소득금액 (양도 − 필요경비)', value: wonText(r.income) },
        { label: '이월결손금 공제 후', value: wonText(r.afterCarry) },
        { label: '과세표준 (250만 원 공제 후)', value: wonText(r.taxableBase) },
        { label: '소득세 20% + 지방소득세 2%', value: wonText(r.totalTax) },
        { label: '세후 차익', value: wonText(r.afterTax) }
      ],
      notes: [
        '2029년 1월 1일 시행 · 250만 원 공제 · 22% 분리과세(법률 제22151호, 2026-12-22 공포)',
        '2026-12-28 기준 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(key) {
    var list = Calc.CRYPTO_TAX.presets, p = null, i;
    for (i = 0; i < list.length; i++) {
      if (list[i].key === key) { p = list[i]; break; }
    }
    if (!p) return;
    if ($('ct-year')) $('ct-year').value = String(p.year);
    if ($('ct-hold')) $('ct-hold').value = p.hold;
    if ($('ct-method')) $('ct-method').value = p.method;
    if ($('ct-proceeds')) $('ct-proceeds').value = UI.won(p.proceeds);
    if ($('ct-rent')) $('ct-rent').value = UI.won(p.rent);
    if ($('ct-cost')) $('ct-cost').value = UI.won(p.cost);
    if ($('ct-market')) $('ct-market').value = UI.won(p.market);
    if ($('ct-fees')) $('ct-fees').value = UI.won(p.fees);
    if ($('ct-loss')) $('ct-loss').value = UI.won(p.carryLoss);
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('ct-form');
    if (!form) return;

    ['ct-proceeds', 'ct-rent', 'ct-cost', 'ct-market', 'ct-fees', 'ct-loss'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    if (SHARE) {
      SHARE.init({
        page: 'crypto-tax.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-crypto-tax-' + SHARE.stamp() + '.png'; },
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
