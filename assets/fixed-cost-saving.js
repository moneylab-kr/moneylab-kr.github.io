/* =========================================================
   구독료·고정비 절감 복리 계산기 (fixed-cost-saving.html) — 28차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.fixedCostSavingCalc 로만 합니다.
   - ① OTT·구독료 ② 커피·카페 ③ 배달·외식 ④ 통신비 ⑤ 기타 고정비의
     월 절감액 합 → 연간 절감액 → 2027 최저시급 10,700원 시간 환산
   - ② 적립 기간·연 수익률·월복리/단리·과세(일반 15.4%·ISA 200/400만·비과세)
   - 결과: 기간별(1·3·5·10·20년)·과세 방식별 표, 월복리·단리 비교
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

  var ITEM_FIELDS = [
    ['ott', 'fc-ott'], ['coffee', 'fc-coffee'], ['delivery', 'fc-delivery'],
    ['telecom', 'fc-telecom'], ['other', 'fc-other']
  ];
  var PRESET_BUTTONS = [
    ['fc-preset-ott-delivery', 'ottDelivery'],
    ['fc-preset-coffee-telecom', 'coffeeTelecom'],
    ['fc-preset-all', 'all'],
    ['fc-preset-light', 'light']
  ];

  function currentMethod() { return isChecked('fc-method-simple') ? 'simple' : 'compound'; }

  function currentTax() {
    var el = $('fc-tax');
    return (el && el.value && Calc.SAVINGS_GOAL.tax[el.value]) ? el.value : 'general';
  }

  function currentInput() {
    return {
      ott: val('fc-ott'), coffee: val('fc-coffee'), delivery: val('fc-delivery'),
      telecom: val('fc-telecom'), other: val('fc-other'),
      years: val('fc-years'), ratePct: val('fc-rate'),
      method: currentMethod(), taxKey: currentTax()
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      ott: String(Math.round(i.ott)), coffee: String(Math.round(i.coffee)),
      delivery: String(Math.round(i.delivery)), telecom: String(Math.round(i.telecom)),
      other: String(Math.round(i.other)), years: String(Math.round(i.years)),
      rate: String(i.ratePct), method: i.method, tax: i.taxKey
    };
  }

  function applyParams(q) {
    var applied = false;
    for (var i = 0; i < ITEM_FIELDS.length; i++) {
      var key = ITEM_FIELDS[i][0], id = ITEM_FIELDS[i][1];
      if (q[key] == null || q[key] === '') continue;
      var n = UI.parse(q[key]);
      if (isFinite(n) && n >= 0 && $(id)) { $(id).value = UI.won(n); applied = true; }
    }
    if (q.years != null && q.years !== '') {
      var y = UI.parse(q.years);
      if (isFinite(y) && y >= 0 && $('fc-years')) { $('fc-years').value = String(Math.round(y)); applied = true; }
    }
    if (q.rate != null && q.rate !== '') {
      var r = UI.parse(q.rate);
      if (isFinite(r) && r >= 0 && $('fc-rate')) { $('fc-rate').value = String(r); applied = true; }
    }
    if (q.method === 'simple' || q.method === 'compound') {
      var m = $(q.method === 'simple' ? 'fc-method-simple' : 'fc-method-compound');
      if (m) m.checked = true;
      applied = true;
    }
    if (q.tax && Calc.SAVINGS_GOAL.tax[q.tax] && $('fc-tax')) {
      $('fc-tax').value = q.tax;
      applied = true;
    }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function hoursText(h) { return (Math.round(h * 10) / 10) + '시간'; }
  function pctText(p) { return (Math.round(p * 10) / 10) + '%'; }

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

  function periodRows(r) {
    var out = [];
    for (var i = 0; i < r.periods.length; i++) {
      var p = r.periods[i];
      var cls = (p.years === r.years) ? ' class="is-highlight"' : '';
      var growth = p.principal > 0 ? ('+' + pctText(p.growthPct)) : '—';
      out.push('<tr' + cls + '><td>' + p.years + '년</td><td class="is-num">' + wonText(p.net) + '</td><td class="is-num">' + wonText(p.principal) +
        '</td><td class="is-num">' + wonText(p.interest) + '</td><td class="is-num">' + wonText(p.tax) + '</td><td class="is-num">' + growth + '</td></tr>');
    }
    return out.join('');
  }

  function taxRows(r) {
    var out = [];
    for (var i = 0; i < r.taxCompare.length; i++) {
      var c = r.taxCompare[i];
      var cls = (c.key === r.taxKey) ? ' class="is-highlight"' : '';
      var diff = i === 0 ? '기준' : ('+' + wonText(c.diffVsGeneral));
      out.push('<tr' + cls + '><td>' + UI.escape(c.fullLabel) + '</td><td class="is-num">' + wonText(c.net) +
        '</td><td class="is-num">' + wonText(c.tax) + '</td><td class="is-num">' + diff + '</td></tr>');
    }
    return out.join('');
  }

  function render() {
    var r = Calc.fixedCostSavingCalc(currentInput());
    last = r;
    setBadge('out-fc-verdict', r);
    UI.text('out-fc-hero-label', r.years + '년 뒤 세후 적립금');
    UI.text('out-fc-hero', r.valid ? wonText(r.net) : '—');
    UI.text('out-fc-hero-sub', r.valid
      ? (r.methodLabel + ' · 연 ' + r.ratePct + '% · ' + r.taxShort + ' · 월 절감 ' + wonText(r.monthly) + ' · ' + r.years + '년(' + r.months + '개월)')
      : '줄이기로 한 월 고정비를 입력하면 적립금이 계산됩니다.');
    UI.text('out-fc-monthly', wonText(r.monthly));
    UI.text('out-fc-annual', wonText(r.annual));
    UI.text('out-fc-hours', hoursText(r.hoursPerYear));
    UI.text('out-fc-principal', wonText(r.principal));
    UI.text('out-fc-interest-gross', wonText(r.interest));
    UI.text('out-fc-tax', wonText(r.tax));
    UI.text('out-fc-interest', wonText(r.netInterest));
    UI.text('out-fc-net', wonText(r.net));
    UI.text('out-fc-growth', r.principal > 0 ? ('+' + pctText(r.growthPct)) : '—');
    UI.html('fc-period-body', periodRows(r));
    UI.html('fc-tax-body', taxRows(r));
    UI.text('out-fc-tax-note', '이자 ' + wonText(r.interest) + ' 중 세금 ' + wonText(r.tax) + ' — ' + r.taxLabel + ' (' + Calc.SAVINGS_GOAL.tax[r.taxKey].note + ').');
    UI.text('fc-note', '월 절감액을 매월 초 적립 · 만기 일시 지급 · ' + r.methodLabel + ' · 연 ' + r.ratePct + '% · ' + r.taxLabel +
      ' · 2027 최저시급 10,700원(고용노동부 고시 제2026-60호) · 근거: 소득세법 제129조(이자소득세 14%), 지방세법 제103조의13, 조세특례제한법 제91조의18(ISA) · 참고용 추정치입니다.');
    listWarnings('fc-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.methodLabel + ' · 연 ' + r.ratePct + '% · ' + r.taxShort + ' · ' + r.years + '년';
    lastSummary =
      '[세후지갑 구독료·고정비 절감 복리]\n' +
      '조건: ' + cond + ' · 월 절감 ' + wonText(r.monthly) + ' (OTT ' + wonText(r.amounts.ott) + ' · 커피 ' + wonText(r.amounts.coffee) +
      ' · 배달 ' + wonText(r.amounts.delivery) + ' · 통신 ' + wonText(r.amounts.telecom) + ' · 기타 ' + wonText(r.amounts.other) + ')\n' +
      '· 월 절감액: ' + wonText(r.monthly) + ' · 연간 절감액: ' + wonText(r.annual) + ' (2027 최저시급 10,700원으로 ' + hoursText(r.hoursPerYear) + ')\n' +
      '· 총 납입 원금: ' + wonText(r.principal) + ' · 세전 이자 ' + wonText(r.interest) + ' · 세금 ' + wonText(r.tax) + '\n' +
      '· 세후 이자: ' + wonText(r.netInterest) + ' · ' + r.years + '년 뒤 세후 적립금: ' + wonText(r.net) + ' (원금 대비 +' + pctText(r.growthPct) + ')';
    lastCard = {
      title: '구독료·고정비 절감 복리',
      subtitle: '월 절감 ' + wonText(r.monthly) + ' · ' + r.years + '년 · 연 ' + r.ratePct + '% · ' + r.methodLabel + ' · ' + r.taxShort,
      headline: {
        label: r.years + '년 뒤 세후 적립금', value: wonText(r.net),
        sub: '총 납입 ' + wonText(r.principal) + ' · 세후 이자 ' + wonText(r.netInterest)
      },
      rows: [
        { label: '월 절감액', value: wonText(r.monthly) },
        { label: '연간 절감액', value: wonText(r.annual) },
        { label: '2027 최저임금 환산', value: hoursText(r.hoursPerYear) + ' (시급 10,700원)' },
        { label: '총 납입 원금', value: wonText(r.principal) },
        { label: '세금 (이자소득세)', value: wonText(r.tax) },
        { label: r.years + '년 뒤 세후 적립금', value: wonText(r.net) }
      ],
      notes: [
        r.methodLabel + ' · 매월 초 적립 · 만기 일시 지급 기준. ' + r.taxLabel + ' (조세특례제한법 제91조의18).',
        '2027 최저시급 10,700원(고용노동부 고시 제2026-60호) · 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(key) {
    var p = Calc.FIXED_COST.presets[key];
    if (!p) return;
    for (var i = 0; i < ITEM_FIELDS.length; i++) {
      var k = ITEM_FIELDS[i][0], id = ITEM_FIELDS[i][1];
      if ($(id) && typeof p.amounts[k] === 'number') $(id).value = UI.won(p.amounts[k]);
    }
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('fc-form');
    if (!form) return;

    ['fc-ott', 'fc-coffee', 'fc-delivery', 'fc-telecom', 'fc-other', 'fc-years'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    if ($('fc-rate')) UI.bindDecimalInput($('fc-rate'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    ['fc-method-compound', 'fc-method-simple'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });
    if ($('fc-tax')) $('fc-tax').addEventListener('change', render);

    if (SHARE) {
      SHARE.init({
        page: 'fixed-cost-saving.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-fixed-cost-saving-' + SHARE.stamp() + '.png'; },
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
