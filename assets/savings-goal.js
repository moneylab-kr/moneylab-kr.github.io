/* =========================================================
   목돈 목표 적금 달성 계산기 (savings-goal.html) — 26차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.savingsGoalCalc 로만 합니다.
   - 목표 금액(세후)·이미 모은 돈·기간(년)·연 수익률·이자 방식(월복리/단리)·
     과세(일반 15.4% · ISA 일반형 200만·서민형 400만 비과세 후 9.9% · 비과세)
   - 결과: 목표까지 필요한 월 납입액, 총 납입 원금, 세전·세후 이자, 세제별 비교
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

  function currentMethod() { return isChecked('sg-method-simple') ? 'simple' : 'compound'; }

  function currentTax() {
    var el = $('sg-tax');
    return (el && el.value && Calc.SAVINGS_GOAL.tax[el.value]) ? el.value : 'general';
  }

  function currentInput() {
    return {
      target: val('sg-target'),
      current: val('sg-current'),
      years: val('sg-years'),
      ratePct: val('sg-rate'),
      method: currentMethod(),
      taxKey: currentTax()
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      target: String(Math.round(i.target)),
      current: String(Math.round(i.current)),
      years: String(Math.round(i.years)),
      rate: String(i.ratePct),
      method: i.method,
      tax: i.taxKey
    };
  }

  var NUM_FIELDS = [['target', 'sg-target'], ['current', 'sg-current'], ['years', 'sg-years'], ['rate', 'sg-rate']];

  function applyParams(q) {
    var applied = false;
    for (var i = 0; i < NUM_FIELDS.length; i++) {
      var key = NUM_FIELDS[i][0], id = NUM_FIELDS[i][1];
      if (q[key] == null || q[key] === '') continue;
      var n = UI.parse(q[key]);
      if (isFinite(n) && n >= 0 && $(id)) {
        $(id).value = (key === 'rate' || key === 'years') ? String(n) : UI.won(n);
        applied = true;
      }
    }
    if (q.method === 'simple' || q.method === 'compound') {
      var r = $(q.method === 'simple' ? 'sg-method-simple' : 'sg-method-compound');
      if (r) r.checked = true;
      applied = true;
    }
    if (q.tax && Calc.SAVINGS_GOAL.tax[q.tax] && $('sg-tax')) {
      $('sg-tax').value = q.tax;
      applied = true;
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
      if (r) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : (r.verdictKey === 'over' ? 'badge--over' : 'badge--warn'));
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function signedWon(n) {
    if (n === 0) return '0원';
    return (n > 0 ? '−' : '+') + wonText(Math.abs(n));
  }

  function compareRows(r) {
    var out = [];
    for (var i = 0; i < r.compare.length; i++) {
      var c = r.compare[i];
      var cls = (c.key === r.taxKey) ? ' class="is-highlight"' : '';
      var rate = c.key === 'exempt' ? '0%' : (c.key === 'general' ? '15.4%' : '9.9% (비과세 ' + UI.won(c.isaExempt) + '원)');
      var diff = i === 0 ? '기준' : signedWon(c.diffVsGeneral);
      var total = i === 0 ? '—' : signedWon(c.totalDiff);
      out.push('<tr' + cls + '><td>' + UI.escape(c.fullLabel) + '</td><td>' + rate + '</td><td class="is-num">' + wonText(c.monthly) +
        '</td><td class="is-num">' + diff + '</td><td class="is-num">' + total + '</td></tr>');
    }
    return out.join('');
  }

  function render() {
    var r = Calc.savingsGoalCalc(currentInput());
    last = r;
    setBadge('out-sg-verdict', r);
    UI.text('out-sg-hero', r.valid ? (r.already ? '0원' : wonText(r.monthly)) : '—');
    UI.text('out-sg-hero-sub', r.valid
      ? (r.methodLabel + ' · 연 ' + r.ratePct + '% · ' + r.taxShort + ' · 목표 ' + wonText(r.target) + ' · ' + r.years + '년(' + r.months + '개월)')
      : '목표 금액을 입력하면 필요한 월 납입액이 계산됩니다.');
    UI.text('out-sg-target', wonText(r.target));
    UI.text('out-sg-period', r.years + '년 (' + r.months + '개월)');
    UI.text('out-sg-current-future', wonText(r.currentFuture));
    UI.text('out-sg-principal', wonText(r.principal));
    UI.text('out-sg-interest-gross', wonText(r.interest));
    UI.text('out-sg-tax', wonText(r.tax));
    UI.text('out-sg-interest', wonText(r.netInterest));
    UI.text('out-sg-net', wonText(r.net));
    UI.text('out-sg-gap', (r.gap >= 0 ? '+' : '−') + wonText(Math.abs(r.gap)));
    UI.html('sg-compare-body', compareRows(r));
    UI.text('out-sg-tax-note', '이자 ' + wonText(r.interest) + ' 중 세금 ' + wonText(r.tax) + ' — ' + r.taxLabel + ' (' + Calc.SAVINGS_GOAL.tax[r.taxKey].note + ').');
    UI.text('sg-note', '목표 금액은 세후 기준 · 매월 초 납입 · 만기 일시 지급 · ' + r.methodLabel + ' · 연 ' + r.ratePct + '% · ' + r.taxLabel +
      ' · 근거: 소득세법 제129조(이자소득세 14%), 조세특례제한법 제91조의18(ISA) · 참고용 추정치입니다.');
    listWarnings('sg-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.methodLabel + ' · 연 ' + r.ratePct + '% · ' + r.taxShort + ' · ' + r.years + '년';
    lastSummary =
      '[세후지갑 목돈 목표 적금 달성]\n' +
      '조건: 목표 ' + wonText(r.target) + ' · 이미 모은 돈 ' + wonText(r.current) + ' · ' + cond + '\n' +
      '· 목표까지 필요한 월 납입액: ' + wonText(r.monthly) + (r.already ? ' (추가 납입 없음)' : '') + '\n' +
      '· 총 납입 원금: ' + wonText(r.principal) + ' · 세전 이자 ' + wonText(r.interest) + ' · 세금 ' + wonText(r.tax) + '\n' +
      '· 세후 이자: ' + wonText(r.netInterest) + ' · 세후 만기 금액 ' + wonText(r.net) + ' (목표 대비 ' + (r.gap >= 0 ? '+' : '−') + wonText(Math.abs(r.gap)) + ')\n' +
      '· 이미 모은 돈의 만기 가치: ' + wonText(r.currentFuture);
    lastCard = {
      title: '목돈 목표 적금 달성',
      subtitle: '목표 ' + wonText(r.target) + ' · ' + r.years + '년 · 연 ' + r.ratePct + '% · ' + r.methodLabel + ' · ' + r.taxShort,
      headline: {
        label: '목표까지 필요한 월 납입액', value: wonText(r.monthly),
        sub: r.already ? '이미 모은 돈만으로 목표 달성' : ('총 납입 ' + wonText(r.principal) + ' · 세후 이자 ' + wonText(r.netInterest))
      },
      rows: [
        { label: '목표 금액 (세후)', value: wonText(r.target) },
        { label: '이미 모은 돈', value: wonText(r.current) },
        { label: '이미 모은 돈의 만기 가치', value: wonText(r.currentFuture) },
        { label: '총 납입 원금', value: wonText(r.principal) },
        { label: '세금 (이자소득세)', value: wonText(r.tax) },
        { label: '세후 만기 금액', value: wonText(r.net) }
      ],
      notes: [
        r.methodLabel + ' · 매월 초 납입 · 만기 일시 지급 기준. ' + r.taxLabel + ' (조세특례제한법 제91조의18).',
        '참고용 추정치이며 실제 금리는 상품·금융회사 안내를 확인하세요.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('sg-form');
    if (!form) return;

    ['sg-target', 'sg-current', 'sg-years'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    if ($('sg-rate')) UI.bindDecimalInput($('sg-rate'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['sg-method-compound', 'sg-method-simple'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });
    if ($('sg-tax')) $('sg-tax').addEventListener('change', render);

    if (SHARE) {
      SHARE.init({
        page: 'savings-goal.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-savings-goal-' + SHARE.stamp() + '.png'; },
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
