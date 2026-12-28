/* =========================================================
   상속·증여 절세 분할 시뮬레이터 (gift-tax-plan.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.giftTaxPlanCalc 하나로만 합니다.
   총 이전 재산과 수증자 구성(배우자·성인/미성년 자녀·사위·며느리)을
   넣으면 ① 한 번에 증여 ② 10년 단위 분할 증여 ③ 사전증여+상속 혼합의
   세금과 절세액을 비교하고, 최적의 사전증여 비율을 찾아줍니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function setMoney(id, v) { if ($(id)) $(id).value = UI.won(v); }
  function radioEl(prefix, value) { return document.getElementById(prefix + value); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readInput() {
    return {
      total: val('gp-total'),
      spouse: val('gp-spouse'),
      adultChildren: val('gp-adult'),
      minorChildren: val('gp-minor'),
      inlaws: val('gp-inlaw'),
      marriageBirth: isChecked('gp-mb'),
      rounds: val('gp-rounds'),
      preGiftPct: val('gp-pregift')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      total: String(val('gp-total')),
      spouse: String(val('gp-spouse')),
      adult: String(val('gp-adult')),
      minor: String(val('gp-minor')),
      inlaw: String(val('gp-inlaw')),
      mb: isChecked('gp-mb') ? '1' : '0',
      rounds: String(val('gp-rounds')),
      pregift: String(val('gp-pregift'))
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.total != null && q.total !== '' && $('gp-total')) {
      var t = UI.parse(q.total);
      if (t >= 0) { setMoney('gp-total', t); applied = true; }
    }
    var ints = [['spouse', 'gp-spouse', 0, 1], ['adult', 'gp-adult', 0, 5], ['minor', 'gp-minor', 0, 5],
      ['inlaw', 'gp-inlaw', 0, 4], ['rounds', 'gp-rounds', 2, 5], ['pregift', 'gp-pregift', 0, 100]];
    for (var i = 0; i < ints.length; i++) {
      var key = ints[i][0], id = ints[i][1], lo = ints[i][2], hi = ints[i][3];
      if (q[key] != null && q[key] !== '' && $(id)) {
        var n = Math.round(UI.parse(q[key]));
        if (n >= 0) { $(id).value = String(Math.max(lo, Math.min(hi, n))); applied = true; }
      }
    }
    if (q.mb === '0' || q.mb === '1') {
      if ($('gp-mb')) { $('gp-mb').checked = (q.mb === '1'); applied = true; }
    }
    return applied;
  }

  function recoValues() {
    return {
      total: String(val('gp-total'))
    };
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function signedWon(n) {
    if (n > 0) return '+ ' + UI.won(n) + '원';
    if (n < 0) return '− ' + UI.won(Math.abs(n)) + '원';
    return '0원';
  }
  function shortText(n) {
    if (n === null || n === undefined) return '—';
    return UI.shortWon(n);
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

  function setBadge(r) {
    var el = $('out-gp-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) {
        if (r.verdictKey === 'split' || r.verdictKey === 'mixed') el.classList.add('badge--safe');
        else if (r.verdictKey === 'one') el.classList.add('badge--warn');
      }
    }
    el.textContent = (r && r.verdictKey !== 'none') ? r.verdict : '—';
  }

  function peopleText(r) {
    var parts = [];
    if (r.spouse) parts.push('배우자 1');
    if (r.adultChildren) parts.push('성인 자녀 ' + r.adultChildren);
    if (r.minorChildren) parts.push('미성년 자녀 ' + r.minorChildren);
    if (r.inlaws) parts.push('사위·며느리 ' + r.inlaws);
    return parts.join(' · ');
  }

  /* ---------- 표 그리기 ---------- */
  function compareRows(r) {
    var rows = [];
    function row(label, one, split, mixed, cls) {
      rows.push('<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' +
        UI.escape(one) + '</td><td>' + UI.escape(split) + '</td><td>' + UI.escape(mixed) + '</td></tr>');
    }
    row('증여세 (사전증여분)', wonText(r.one.tax), wonText(r.split.tax), wonText(r.mixed.preGiftTax), 'is-highlight');
    row('상속세', '—', '—', wonText(r.mixed.inheritTax));
    row('세금 합계', wonText(r.one.tax), wonText(r.split.tax), wonText(r.mixed.totalTax), 'is-highlight');
    row('세후 이전 재산', wonText(r.total - r.one.tax), wonText(r.total - r.split.tax), wonText(r.total - r.mixed.totalTax));
    row('한 번에 증여 대비 절세액', '—', signedWon(r.split.saving), signedWon(r.mixedSaving));
    row('증여 비율', '100% 한 번에', '10년 간격 ' + r.rounds + '회 균등', '사전증여 ' + r.preGiftPct + '% · 상속 ' + (100 - r.preGiftPct) + '%');
    return rows.join('');
  }

  function peopleRows(r) {
    var rows = [];
    for (var i = 0; i < r.one.rows.length; i++) {
      var x = r.one.rows[i];
      rows.push('<tr' + (x.tax > 0 ? ' class="is-highlight"' : '') + '>' +
        '<td>' + UI.escape(x.label) + '</td>' +
        '<td>' + UI.escape(wonText(x.amount)) + '</td>' +
        '<td>' + UI.escape(wonText(x.deduction)) + '</td>' +
        '<td>' + UI.escape(wonText(x.taxable)) + '</td>' +
        '<td>' + UI.escape(wonText(x.computedTax)) + '</td>' +
        '<td>' + UI.escape(wonText(x.filingCredit)) + '</td>' +
        '<td>' + UI.escape(wonText(x.tax)) + '</td></tr>');
    }
    return rows.join('');
  }

  function roundRows(r) {
    var rows = [];
    for (var i = 0; i < r.split.rounds.length; i++) {
      var x = r.split.rounds[i];
      rows.push('<tr' + (i === 0 ? ' class="is-highlight"' : '') + '>' +
        '<td>' + x.round + '회차 (' + (x.round === 1 ? '지금' : ((x.round - 1) * 10) + '년 후') + ')</td>' +
        '<td>' + UI.escape(wonText(x.amount)) + '</td>' +
        '<td>' + UI.escape(wonText(x.tax)) + '</td>' +
        '<td>' + UI.escape(wonText(x.cumulativeTax)) + '</td></tr>');
    }
    return rows.join('');
  }

  function mixedRows(r) {
    var m = r.mixed;
    var rows = [];
    function add(label, value, cls) {
      rows.push('<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td></tr>');
    }
    add('사전증여액 (' + m.pct + '%)', wonText(m.preGift));
    add('사전증여 증여세 (신고세액공제 3% 반영)', wonText(m.preGiftTax));
    add('상속재산 (잔여)', wonText(m.remaining));
    if (m.remaining > 0 && r.heirCount > 0) {
      add('상속세 과세가액 (10년 내 사전증여 합산)', wonText(m.preGift + m.remaining));
      add('인적공제 (' + (m.baseMode === 'lump' ? '일괄공제 5억' : '기초공제+자녀공제') + ')', wonText(m.basicOrLump));
      add('배우자 상속공제', wonText(m.spouseDeduction));
      add('상속공제 합계', wonText(m.totalDeduction));
      add('상속세 과세표준', wonText(m.inheritTaxBase));
      add('상속세 산출세액', wonText(m.inheritComputedTax));
      add('기납부 증여세액 공제', '− ' + wonText(m.priorCredit));
      add('상속세 신고세액공제 3%', '− ' + wonText(m.inhFilingCredit));
      add('상속세', wonText(m.inheritTax), 'is-highlight');
    } else if (m.remaining > 0 && r.heirCount === 0) {
      add('상속 대상 없음', '전액 한 번에 증여로 계산');
    } else {
      add('상속', '잔여 0원 — 상속세 없음');
    }
    add('혼합 전략 세금 합계', wonText(m.totalTax), 'is-highlight');
    return rows.join('');
  }

  /* ---------- 요약 문장 ---------- */
  function summaryText(r) {
    if (!r || !r.valid) {
      return '총 이전 재산과 수증자 구성을 입력하면 세 가지 전략의 세금과 절세액을 비교합니다.';
    }
    var s = '총 ' + wonText(r.total) + '을 ' + peopleText(r) + '(' + r.peopleCount + '명)에게 넘길 때, ';
    s += '한 번에 증여하면 증여세 ' + wonText(r.one.tax) + ', 10년 간격 ' + r.rounds + '회 분할하면 ' + wonText(r.split.tax) +
      '(' + (r.split.saving >= 0 ? '절세 ' + signedWon(r.split.saving) : '오히려 ' + signedWon(-r.split.saving) + ' 증가') + '), ';
    if (r.heirCount > 0) {
      s += '사전증여 ' + r.preGiftPct + '% + 상속 ' + (100 - r.preGiftPct) + '% 혼합은 ' + wonText(r.mixed.totalTax) +
        '(사전증여세 ' + wonText(r.mixed.preGiftTax) + ' + 상속세 ' + wonText(r.mixed.inheritTax) + ')입니다. ';
      s += '이 구성에서 세금이 가장 적은 사전증여 비율은 ' + r.bestMixPct + '%(세금 ' + wonText(r.bestMixTax) + ')이고, ';
      s += '아무런 사전증여 없이 상속만 하면 ' + wonText(r.inheritOnlyTax) + '입니다. ';
    } else {
      s += '배우자·자녀가 없어 상속 대상이 없으므로 혼합 전략은 전액 증여로 계산했습니다. ';
    }
    if (r.verdictKey === 'one') {
      s += '세 가지만 비교하면 한 번에 증여가 그대로 가장 적습니다.';
    } else {
      s += '세 가지 중에서는 ' + r.bestLabel + '이 가장 적어 ' + wonText(r.bestSaving) + '을 아낍니다.';
    }
    return s;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '총 ' + wonText(r.total) + ' · ' + peopleText(r) + (r.marriageBirth ? ' · 혼인·출산 공제' : '') +
      ' · 분할 ' + r.rounds + '회 · 사전증여 ' + r.preGiftPct + '%';
    lastSummary =
      '[세후지갑 상속·증여 절세 분할 시뮬레이션]\n' +
      '조건: ' + cond + '\n' +
      '· 한 번에 증여: ' + wonText(r.one.tax) + '\n' +
      '· 10년 단위 ' + r.rounds + '회 분할 증여: ' + wonText(r.split.tax) + ' (절세 ' + signedWon(r.split.saving) + ')\n' +
      '· 사전증여 ' + r.preGiftPct + '% + 상속: ' + wonText(r.mixed.totalTax) +
      ' (증여세 ' + wonText(r.mixed.preGiftTax) + ' + 상속세 ' + wonText(r.mixed.inheritTax) + ', 절세 ' + signedWon(r.mixedSaving) + ')\n' +
      '· 상속만(사전증여 0%): ' + wonText(r.inheritOnlyTax) + '\n' +
      '· 최적 사전증여 비율: ' + (r.bestMixPct === null ? '상속 대상 없음' : r.bestMixPct + '% (세금 ' + wonText(r.bestMixTax) + ')') + '\n' +
      '· 판정: ' + r.verdict + (r.bestSaving > 0 ? ' (절세 ' + wonText(r.bestSaving) + ')' : '');

    lastCard = {
      title: '상속·증여 절세 분할 시뮬레이터',
      subtitle: cond,
      headline: {
        label: '세 가지 중 가장 유리한 방법',
        value: r.verdict,
        sub: '한 번에 ' + shortText(r.one.tax) + ' · 분할 ' + shortText(r.split.tax) + ' · 혼합 ' + shortText(r.mixed.totalTax) +
          (r.bestSaving > 0 ? ' · 절세 ' + shortText(r.bestSaving) : '')
      },
      rows: [
        { label: '한 번에 증여', value: wonText(r.one.tax) },
        { label: '10년 단위 ' + r.rounds + '회 분할', value: wonText(r.split.tax) + ' (절세 ' + signedWon(r.split.saving) + ')' },
        { label: '사전증여 ' + r.preGiftPct + '% + 상속', value: wonText(r.mixed.totalTax) + ' (절세 ' + signedWon(r.mixedSaving) + ')' },
        { label: '상속만 (사전증여 0%)', value: wonText(r.inheritOnlyTax) },
        { label: '최적 사전증여 비율', value: r.bestMixPct === null ? '상속 대상 없음' : r.bestMixPct + '% · ' + wonText(r.bestMixTax) },
        { label: '세후 이전 재산 (최선 전략)', value: wonText(r.total - r.bestTax) }
      ],
      notes: [
        '총 이전 재산을 수증자 수로 균등하게 나눈다고 가정한 참고용 추정치입니다.',
        '상속세는 10년 내 사전증여 합산·일괄공제·배우자 상속공제·기납부 증여세액 공제·신고세액공제 3%를 반영하고, 채무·장례비·금융재산공제는 반영하지 않았습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    var r = Calc.giftTaxPlanCalc(readInput());
    last = r;
    setBadge(r);

    if (!r.valid) {
      UI.text('out-gp-hero-label', '가장 세금이 적은 방법');
      UI.text('out-gp-hero', '—');
      UI.text('out-gp-hero-sub', '총 이전 재산과 수증자를 입력하면 세 가지 전략을 비교합니다.');
      ['out-gp-one', 'out-gp-split', 'out-gp-mixed', 'out-gp-save-split', 'out-gp-save-mixed',
        'out-gp-best-mix', 'out-gp-inherit-only', 'out-gp-people'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('gp-summary', summaryText(r));
      UI.html('gp-compare-body', '');
      UI.html('gp-people-body', '');
      UI.html('gp-rounds-body', '');
      UI.html('gp-mixed-body', '');
      listWarnings('gp-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-gp-hero-label', '가장 세금이 적은 방법');
    UI.text('out-gp-hero', r.verdict);
    UI.text('out-gp-hero-sub', r.verdictKey === 'one' ? '한 번에 증여 ' + wonText(r.one.tax) :
      r.bestLabel + ' · 세금 ' + wonText(r.bestTax) + ' · 한 번에 증여 대비 ' + wonText(r.bestSaving) + ' 절세');
    UI.text('out-gp-one', wonText(r.one.tax));
    UI.text('out-gp-split', wonText(r.split.tax));
    UI.text('out-gp-mixed', wonText(r.mixed.totalTax));
    UI.text('out-gp-save-split', signedWon(r.split.saving));
    UI.text('out-gp-save-mixed', signedWon(r.mixedSaving));
    UI.text('out-gp-best-mix', r.bestMixPct === null ? '상속 대상 없음' : r.bestMixPct + '% · ' + wonText(r.bestMixTax));
    UI.text('out-gp-inherit-only', r.heirCount > 0 ? wonText(r.inheritOnlyTax) : '상속 대상 없음');
    UI.text('out-gp-people', r.peopleCount + '명 (상속인 ' + r.heirCount + '명)');
    UI.text('gp-summary', summaryText(r));
    UI.html('gp-compare-body', compareRows(r));
    UI.html('gp-people-body', peopleRows(r));
    UI.html('gp-rounds-body', roundRows(r));
    UI.html('gp-mixed-body', mixedRows(r));
    listWarnings('gp-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('gp-form')) return;

    UI.bindNumberInput($('gp-total'), render);
    UI.bindNumberInput($('gp-spouse'), render);
    UI.bindNumberInput($('gp-adult'), render);
    UI.bindNumberInput($('gp-minor'), render);
    UI.bindNumberInput($('gp-inlaw'), render);
    UI.bindNumberInput($('gp-rounds'), render);
    UI.bindNumberInput($('gp-pregift'), render);

    var form = $('gp-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'gift-tax-plan.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-gift-tax-plan-' + SHARE.stamp() + '.png'; },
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
