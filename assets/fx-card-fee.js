/* =========================================================
   해외결제 카드·환전·DCC 수수료 비교 계산기 (fx-card-fee.html) — 30차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.fxCardFeeCalc 로만 합니다.
   - ① 통화 5종(USD·JPY·EUR·VND·THB) · 외화 금액 · 기준 환율(원/단위, 직접 수정)
   - ② 결제 수단 4종: 트래블카드 · 신용카드 현지통화 · 신용카드 DCC(원화) · 은행 현금 환전
     · 국제브랜드 수수료(Visa·Mastercard·JCB·AMEX) + 해외서비스 수수료 0.18~0.3%
     · DCC 가맹점 마크업 3~8%(기본 5%) + 해외원화결제 수수료
     · 은행 현찰 스프레드(주요 1.75%·동남아 참고) × 우대율 0/50/80/90/100%
   - 결과: 4수단 비교표 · DCC 마크업 민감도 표 · 사용액 규모별 표 · 프리셋 4종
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

  var AMOUNT_UNITS = { USD: '달러', JPY: '엔', EUR: '유로', VND: '동', THB: '바트' };
  var PRESET_BUTTONS = [
    ['fx-preset-tokyo', 'tokyo'],
    ['fx-preset-usa', 'usa'],
    ['fx-preset-europe', 'europe'],
    ['fx-preset-danang', 'danang']
  ];
  var TEXT_FIELDS = [
    ['currency', 'fx-currency'], ['brand', 'fx-brand'], ['bankPref', 'fx-bank-pref']
  ];
  var DECIMAL_FIELDS = [
    ['brandFee', 'fx-brand-fee'], ['serviceFee', 'fx-service-fee'], ['dccMarkup', 'fx-dcc-markup'],
    ['travelSpread', 'fx-travel-spread'], ['travelFee', 'fx-travel-fee'], ['bankSpread', 'fx-bank-spread']
  ];

  function curOf(key) {
    var list = Calc.FX_CARD_FEE.currencies;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i];
    }
    return list[1];
  }

  function brandOf(key) {
    var list = Calc.FX_CARD_FEE.brands;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i];
    }
    return list[0];
  }

  function validCurrency(key) {
    var list = Calc.FX_CARD_FEE.currencies;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return key;
    }
    return 'JPY';
  }

  function validBrand(key) {
    var list = Calc.FX_CARD_FEE.brands;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return key;
    }
    return 'visa';
  }

  function currentInput() {
    return {
      currency: validCurrency(strVal('fx-currency')),
      amount: val('fx-amount'),
      rate: val('fx-rate'),
      brand: validBrand(strVal('fx-brand')),
      brandPct: val('fx-brand-fee'),
      servicePct: val('fx-service-fee'),
      dccPct: val('fx-dcc-markup'),
      travelSpreadPct: val('fx-travel-spread'),
      travelFeePct: val('fx-travel-fee'),
      bankSpreadPct: val('fx-bank-spread'),
      bankPrefPct: val('fx-bank-pref')
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      currency: i.currency,
      amount: String(Math.round(i.amount)),
      rate: String(i.rate),
      brand: i.brand,
      brandFee: String(i.brandPct),
      serviceFee: String(i.servicePct),
      dccMarkup: String(i.dccPct),
      travelSpread: String(i.travelSpreadPct),
      travelFee: String(i.travelFeePct),
      bankSpread: String(i.bankSpreadPct),
      bankPref: String(Math.round(i.bankPrefPct))
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.currency && $('fx-currency')) {
      var ck = validCurrency(q.currency);
      if (Calc.FX_CARD_FEE.currencies.some(function (c) { return c.key === q.currency; })) {
        $('fx-currency').value = ck; applied = true;
      }
    }
    if (q.amount != null && q.amount !== '') {
      var a = UI.parse(q.amount);
      if (isFinite(a) && a >= 0 && $('fx-amount')) { $('fx-amount').value = UI.won(a); applied = true; }
    }
    if (q.rate != null && q.rate !== '') {
      var r = UI.parse(q.rate);
      if (isFinite(r) && r > 0 && $('fx-rate')) { $('fx-rate').value = String(r); applied = true; }
    }
    if (q.brand && $('fx-brand')) {
      if (Calc.FX_CARD_FEE.brands.some(function (b) { return b.key === q.brand; })) {
        $('fx-brand').value = validBrand(q.brand); applied = true;
      }
    }
    var map = {
      brandFee: 'fx-brand-fee', serviceFee: 'fx-service-fee', dccMarkup: 'fx-dcc-markup',
      travelSpread: 'fx-travel-spread', travelFee: 'fx-travel-fee', bankSpread: 'fx-bank-spread'
    };
    Object.keys(map).forEach(function (k) {
      if (q[k] == null || q[k] === '') return;
      var n = UI.parse(q[k]);
      if (isFinite(n) && n >= 0 && $(map[k])) { $(map[k]).value = String(n); applied = true; }
    });
    if (q.bankPref != null && q.bankPref !== '') {
      var p = String(Math.round(UI.parse(q.bankPref)));
      if (Calc.FX_CARD_FEE.bankPrefs.indexOf(Number(p)) >= 0 && $('fx-bank-pref')) {
        $('fx-bank-pref').value = p; applied = true;
      }
    }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function signedWon(n) { return (n > 0 ? '+' : '') + UI.won(n) + '원'; }
  function pctText(p) { return (Math.round(p * 100) / 100) + '%'; }
  function rateText(n) {
    var v = Math.round(n * 100) / 100;
    var parts = String(v).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.') + '원';
  }
  function amountText(amount, curKey) {
    return UI.won(amount) + (AMOUNT_UNITS[curKey] || '');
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

  function setBadge(id, r) {
    var el = $(id);
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : 'badge--warn');
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function compareRows(r) {
    var out = [];
    for (var i = 0; i < r.options.length; i++) {
      var o = r.options[i];
      var cls = o.isBest ? ' class="is-highlight"' : '';
      var diff = o.isBest ? '최저' : signedWon(o.total - r.bestTotal);
      out.push('<tr' + cls + '><td>' + UI.escape(o.label) + '</td><td class="is-num">' + pctText(o.effectivePct) +
        '</td><td class="is-num">' + wonText(o.fee) + '</td><td class="is-num">' + wonText(o.total) +
        '</td><td class="is-num">' + diff + '</td></tr>');
    }
    return out.join('');
  }

  function dccRows(r) {
    var out = [];
    for (var i = 0; i < r.dccTable.length; i++) {
      var p = r.dccTable[i];
      var cls = p.isCurrent ? ' class="is-highlight"' : '';
      out.push('<tr' + cls + '><td>' + p.markupPct + '%</td><td class="is-num">' + wonText(p.total) +
        '</td><td class="is-num">' + signedWon(p.extra) + '</td><td class="is-num">' + signedWon(p.diffVsLocal) + '</td></tr>');
    }
    return out.join('');
  }

  function spendRows(r) {
    var out = [];
    for (var i = 0; i < r.spendGrid.length; i++) {
      var p = r.spendGrid[i];
      var cls = p.isCurrent ? ' class="is-highlight"' : '';
      out.push('<tr' + cls + '><td>' + UI.escape(amountText(p.amount, r.currency)) + '</td><td class="is-num">' + wonText(p.baseKrw) +
        '</td><td>' + UI.escape(p.bestLabel) + '</td><td class="is-num">' + wonText(p.bestTotal) +
        '</td><td class="is-num">' + wonText(p.dccTotal) + '</td><td class="is-num">' + signedWon(p.dccMinusBest) + '</td></tr>');
    }
    return out.join('');
  }

  function updateCurrencyLabels(r) {
    if ($('fx-rate-unit')) $('fx-rate-unit').textContent = r.unitLabel;
    if ($('fx-amount-unit')) $('fx-amount-unit').textContent = AMOUNT_UNITS[r.currency] || '';
    if ($('fx-bank-spread-unit')) $('fx-bank-spread-unit').textContent = r.currencyShort + ' 기본 ' + r.bankSpreadPct + '%';
  }

  function render() {
    var r = Calc.fxCardFeeCalc(currentInput());
    last = r;
    updateCurrencyLabels(r);
    setBadge('out-fx-verdict', r);
    UI.text('out-fx-hero-label', '최저 비용 청구액');
    UI.text('out-fx-hero', r.valid ? wonText(r.bestTotal) : '—');
    UI.text('out-fx-hero-sub', r.valid
      ? (r.unitLabel + ' ' + rateText(r.rate) + ' 기준 환산 ' + wonText(r.baseKrw) + ' · ' + r.bestLabel + ' 수수료 ' + wonText(r.bestFee))
      : '결제 금액과 기준 환율을 입력하면 4가지 수단을 비교합니다.');
    UI.text('out-fx-base', r.valid ? wonText(r.baseKrw) : '—');
    UI.text('out-fx-travel', r.valid ? wonText(r.byKey.travel.total) : '—');
    UI.text('out-fx-credit', r.valid ? wonText(r.byKey.credit.total) : '—');
    UI.text('out-fx-dcc', r.valid ? wonText(r.byKey.dcc.total) : '—');
    UI.text('out-fx-bank', r.valid ? wonText(r.byKey.bank.total) : '—');
    UI.text('out-fx-gap', r.valid ? wonText(r.gapBestSecond) : '—');
    UI.text('out-fx-dcc-loss', r.valid ? wonText(r.dccExtraVsLocal) : '—');
    UI.text('out-fx-range', r.valid ? wonText(r.maxExtra) : '—');
    UI.html('fx-compare-body', compareRows(r));
    UI.html('fx-dcc-body', dccRows(r));
    UI.html('fx-spend-body', spendRows(r));
    UI.text('out-fx-note', r.valid
      ? ('기준 환율 ' + r.unitLabel + ' ' + rateText(r.rate) + ' (' + Calc.FX_CARD_FEE.referenceNote + ', 실시간 아님) · 기준 환산 ' +
         wonText(r.baseKrw) + ' · 트래블카드 ' + wonText(r.byKey.travel.total) + ' / 신용카드 현지통화 ' + wonText(r.byKey.credit.total) +
         ' / DCC ' + wonText(r.byKey.dcc.total) + ' / 은행 현금(우대 ' + r.bankPrefPct + '%) ' + wonText(r.byKey.bank.total) +
         ' · 국제브랜드 ' + r.brandLabel + ' ' + pctText(r.brandPct) + '% · 해외서비스 ' + pctText(r.servicePct) +
         '% · DCC 마크업 ' + pctText(r.dccPct) + '% · 은행 현찰 스프레드 ' + pctText(r.bankSpreadPct) + '% × 우대 ' +
         r.bankPrefPct + '% = ' + pctText(r.bankEffectiveSpreadPct) + '% · 참고용 추정치이며 실시간 환율이 아닙니다.')
      : ('기준 환율 기본값은 ' + Calc.FX_CARD_FEE.referenceNote + '이며 직접 수정할 수 있습니다. 실시간 환율이 아닙니다.'));
    listWarnings('fx-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.currency + ' ' + amountText(r.amount, r.currency) + ' · ' + r.unitLabel + ' ' + rateText(r.rate) +
      ' · ' + r.brandLabel + ' ' + pctText(r.brandPct) + '% + 해외서비스 ' + pctText(r.servicePct) +
      '% · DCC ' + pctText(r.dccPct) + '% · 은행 우대 ' + r.bankPrefPct + '%';
    lastSummary =
      '[세후지갑 해외결제·환전·DCC 수수료 비교]\n' +
      '조건: ' + cond + '\n' +
      '· 기준 환산액: ' + wonText(r.baseKrw) + ' (' + r.unitLabel + ' ' + rateText(r.rate) + ')\n' +
      '· 트래블카드: ' + wonText(r.byKey.travel.total) + ' (수수료 ' + wonText(r.byKey.travel.fee) + ', ' + pctText(r.byKey.travel.effectivePct) + ')\n' +
      '· 신용카드 현지통화: ' + wonText(r.byKey.credit.total) + ' (수수료 ' + wonText(r.byKey.credit.fee) + ', ' + pctText(r.byKey.credit.effectivePct) + ')\n' +
      '· 신용카드 DCC(원화): ' + wonText(r.byKey.dcc.total) + ' (수수료 ' + wonText(r.byKey.dcc.fee) + ', ' + pctText(r.byKey.dcc.effectivePct) + ')\n' +
      '· 은행 현금 환전: ' + wonText(r.byKey.bank.total) + ' (수수료 ' + wonText(r.byKey.bank.fee) + ', ' + pctText(r.byKey.bank.effectivePct) + ')\n' +
      '· 최저: ' + r.bestLabel + ' ' + wonText(r.bestTotal) + ' · 2위(' + r.secondShort + ')보다 ' + wonText(r.gapBestSecond) +
      ' 절약 · 최고-최저 차이 ' + wonText(r.maxExtra) + ' · DCC는 현지통화보다 ' + wonText(r.dccExtraVsLocal) + ' 더 냅니다.';
    lastCard = {
      title: '해외결제·환전·DCC 수수료',
      subtitle: r.currency + ' ' + amountText(r.amount, r.currency) + ' · ' + r.unitLabel + ' ' + rateText(r.rate) + ' · 최저 ' + r.bestShort,
      headline: {
        label: '최저 비용 청구액 (' + r.bestShort + ')', value: wonText(r.bestTotal),
        sub: '기준 환산 ' + wonText(r.baseKrw) + ' · 수수료 ' + wonText(r.bestFee)
      },
      rows: [
        { label: '트래블카드', value: wonText(r.byKey.travel.total) },
        { label: '신용카드 현지통화', value: wonText(r.byKey.credit.total) },
        { label: '신용카드 DCC(원화)', value: wonText(r.byKey.dcc.total) },
        { label: '은행 현금 환전(우대 ' + r.bankPrefPct + '%)', value: wonText(r.byKey.bank.total) },
        { label: 'DCC 추가 부담 (현지통화 대비)', value: wonText(r.dccExtraVsLocal) }
      ],
      notes: [
        '기준 환율 ' + r.unitLabel + ' ' + rateText(r.rate) + ' (' + Calc.FX_CARD_FEE.referenceNote + ', 실시간 아님) · 국제브랜드 ' +
          r.brandLabel + ' ' + pctText(r.brandPct) + '% · 해외서비스 ' + pctText(r.servicePct) + '% · DCC ' + pctText(r.dccPct) + '%',
        '수수료율은 카드사·은행·가맹점에 따라 달라질 수 있는 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function syncCurrencyDefaults(currencyKey) {
    var c = curOf(currencyKey);
    if ($('fx-rate')) $('fx-rate').value = String(c.rate);
    if ($('fx-bank-spread')) $('fx-bank-spread').value = String(c.bankSpreadPct);
  }

  function applyPreset(key) {
    var list = Calc.FX_CARD_FEE.presets, p = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) { p = list[i]; break; }
    }
    if (!p) return;
    var c = curOf(p.currency);
    if ($('fx-currency')) $('fx-currency').value = c.key;
    if ($('fx-amount')) $('fx-amount').value = UI.won(p.amount);
    if ($('fx-rate')) $('fx-rate').value = String(c.rate);
    if ($('fx-brand')) $('fx-brand').value = 'visa';
    if ($('fx-brand-fee')) $('fx-brand-fee').value = String(Calc.FX_CARD_FEE.defaultBrandPct);
    if ($('fx-service-fee')) $('fx-service-fee').value = String(Calc.FX_CARD_FEE.defaultServicePct);
    if ($('fx-dcc-markup')) $('fx-dcc-markup').value = String(Calc.FX_CARD_FEE.defaultDccPct);
    if ($('fx-travel-spread')) $('fx-travel-spread').value = '0';
    if ($('fx-travel-fee')) $('fx-travel-fee').value = '0';
    if ($('fx-bank-spread')) $('fx-bank-spread').value = String(c.bankSpreadPct);
    if ($('fx-bank-pref')) $('fx-bank-pref').value = '0';
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('fx-form');
    if (!form) return;

    if ($('fx-amount')) UI.bindNumberInput($('fx-amount'), render);
    if ($('fx-rate')) UI.bindDecimalInput($('fx-rate'), render);
    DECIMAL_FIELDS.forEach(function (pair) {
      if ($(pair[1])) UI.bindDecimalInput($(pair[1]), render);
    });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    if ($('fx-currency')) {
      $('fx-currency').addEventListener('change', function () {
        syncCurrencyDefaults($('fx-currency').value);
        render();
      });
    }
    if ($('fx-brand')) {
      $('fx-brand').addEventListener('change', function () {
        var b = brandOf($('fx-brand').value);
        if ($('fx-brand-fee')) $('fx-brand-fee').value = String(b.feePct);
        render();
      });
    }
    if ($('fx-bank-pref')) $('fx-bank-pref').addEventListener('change', render);

    if (SHARE) {
      SHARE.init({
        page: 'fx-card-fee.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-fx-card-fee-' + SHARE.stamp() + '.png'; },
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
