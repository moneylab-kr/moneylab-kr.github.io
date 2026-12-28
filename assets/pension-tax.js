/* =========================================================
   연금저축·IRP 세액공제 & 수령세율 계산기 (pension-tax.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.pensionTaxCalc 하나로만 합니다.
   세액공제(연금저축 600만·합산 900만, 16.5%·13.2%)와
   연말정산 환급 예상액, 55세 이후 연금수령 시 연금소득세
   (5.5%·4.4%·3.3%), 중도해지 기타소득세(16.5%)를 비교합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function setMoney(id, v) { if ($(id)) $(id).value = UI.won(v); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readAge() {
    if (isChecked('pt-age-80')) return 'over80';
    if (isChecked('pt-age-70')) return '70s';
    return '55to69';
  }

  function readAgeValue() {
    if (isChecked('pt-age-80')) return '80';
    if (isChecked('pt-age-70')) return '70';
    return '55';
  }

  function readInput() {
    return {
      salary: val('pt-salary'),
      savings: val('pt-savings'),
      irp: val('pt-irp'),
      years: val('pt-years'),
      gain: val('pt-gain'),
      ageKey: readAge(),
      annualPension: val('pt-annual')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      salary: val('pt-salary'),
      savings: val('pt-savings'),
      irp: val('pt-irp'),
      years: val('pt-years'),
      gain: val('pt-gain'),
      age: readAgeValue(),
      annual: val('pt-annual')
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.salary != null && q.salary !== '' && $('pt-salary')) {
      var s = UI.parse(q.salary);
      if (s >= 0) { setMoney('pt-salary', s); applied = true; }
    }
    if (q.savings != null && q.savings !== '' && $('pt-savings')) {
      var sv = UI.parse(q.savings);
      if (sv >= 0) { setMoney('pt-savings', sv); applied = true; }
    }
    if (q.irp != null && q.irp !== '' && $('pt-irp')) {
      var ir = UI.parse(q.irp);
      if (ir >= 0) { setMoney('pt-irp', ir); applied = true; }
    }
    if (q.years != null && q.years !== '' && $('pt-years')) {
      var y = Math.round(UI.parse(q.years));
      if (y >= 1) { $('pt-years').value = String(y); applied = true; }
    }
    if (q.gain != null && q.gain !== '' && $('pt-gain')) {
      var g = UI.parse(q.gain);
      if (g >= 0) { setMoney('pt-gain', g); applied = true; }
    }
    if (q.annual != null && q.annual !== '' && $('pt-annual')) {
      var a = UI.parse(q.annual);
      if (a >= 0) { setMoney('pt-annual', a); applied = true; }
    }
    if (q.age === '55' || q.age === '70' || q.age === '80') {
      var id = q.age === '80' ? 'pt-age-80' : (q.age === '70' ? 'pt-age-70' : 'pt-age-55');
      var radio = $(id);
      if (radio) { radio.checked = true; applied = true; }
    }
    return applied;
  }

  function recoValues() {
    return {
      salary: String(val('pt-salary')),
      savings: String(val('pt-savings')),
      irp: String(val('pt-irp'))
    };
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function signedWon(n) {
    if (n > 0) return '+ ' + UI.won(n) + '원';
    if (n < 0) return '− ' + UI.won(Math.abs(n)) + '원';
    return '0원';
  }
  function pctText(n) { return UI.pct(n, 1); }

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
    var el = $('out-pt-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) {
        if (r.verdictKey === 'safe') el.classList.add('badge--safe');
        else if (r.verdictKey === 'over') el.classList.add('badge--warn');
      }
    }
    el.textContent = (r && r.valid) ? r.verdict : '—';
  }

  /* ---------- 표 그리기 ---------- */
  function limitRows(r) {
    var L = r.limits;
    return '' +
      '<tr>' +
      '<td>연금저축</td>' +
      '<td>' + UI.escape(UI.won(L.savingsLimit) + '원') + '</td>' +
      '<td>' + UI.escape(wonText(r.savings)) + '</td>' +
      '<td>' + UI.escape(wonText(r.savingsEligible)) + '</td>' +
      '<td>' + UI.escape(wonText(r.savingsUnused)) + '</td>' +
      '</tr>' +
      '<tr>' +
      '<td>IRP (퇴직연금 DC·IRP 자기부담금)</td>' +
      '<td>' + UI.escape('합산 900만 원 중 ' + UI.won(Math.max(0, L.combinedLimit - r.savingsEligible)) + '원') + '</td>' +
      '<td>' + UI.escape(wonText(r.irp)) + '</td>' +
      '<td>' + UI.escape(wonText(r.irpEligible)) + '</td>' +
      '<td>' + UI.escape(wonText(r.irpUnused)) + '</td>' +
      '</tr>' +
      '<tr class="is-highlight">' +
      '<td>합계 (세액공제 한도 900만 원)</td>' +
      '<td>' + UI.escape(UI.won(L.combinedLimit) + '원') + '</td>' +
      '<td>' + UI.escape(wonText(r.contribution)) + '</td>' +
      '<td>' + UI.escape(wonText(r.eligible)) + '</td>' +
      '<td>' + UI.escape(wonText(r.excess)) + '</td>' +
      '</tr>';
  }

  function bracketRows(r) {
    var rates = Calc.PENSION_CREDIT;
    var keys = ['low', 'high'];
    var rows = [];
    for (var i = 0; i < keys.length; i++) {
      var b = rates[keys[i]];
      var inc = Math.floor(r.eligible * b.incomePct / 100);
      var loc = Math.floor(inc * 0.1);
      var tot = inc + loc;
      var cur = r.bracket.key === b.key;
      rows.push(
        '<tr' + (cur ? ' class="is-highlight"' : '') + '>' +
        '<td>' + UI.escape(b.label) + (cur ? ' <span style="color:var(--muted);font-size:.78rem">(내 조건)</span>' : '') + '</td>' +
        '<td>' + UI.escape(wonText(r.eligible)) + '</td>' +
        '<td>' + UI.escape(wonText(inc)) + '</td>' +
        '<td>' + UI.escape(wonText(loc)) + '</td>' +
        '<td>' + UI.escape(wonText(tot)) + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  function compareRows(r) {
    var rows = [];
    rows.push(
      '<tr class="is-highlight">' +
      '<td>55세 이후 연금수령 (' + UI.escape(r.ageLabel) + ')' +
      (r.overLimit ? ' — 연 1,500만 원 초과 16.5%' : '') + '</td>' +
      '<td>' + UI.escape(wonText(r.taxableBalance)) + '</td>' +
      '<td>' + UI.escape(pctText(r.pensionRatePct)) + '</td>' +
      '<td>' + UI.escape(wonText(r.pensionTotalTax)) + '</td>' +
      '<td>' + UI.escape(signedWon(r.netPension)) + '</td>' +
      '</tr>');
    rows.push(
      '<tr>' +
      '<td>중도해지 · 연금 외 수령 (55세 미만)</td>' +
      '<td>' + UI.escape(wonText(r.taxableBalance)) + '</td>' +
      '<td>' + UI.escape(pctText(16.5)) + '</td>' +
      '<td>' + UI.escape(wonText(r.terminationTax)) + '</td>' +
      '<td>' + UI.escape(signedWon(r.netTerm)) + '</td>' +
      '</tr>');
    rows.push(
      '<tr>' +
      '<td>차이 (연금수령이 아끼는 세금)</td>' +
      '<td>—</td>' +
      '<td>' + UI.escape(pctText(r.pensionRatePct) + ' vs ' + pctText(16.5)) + '</td>' +
      '<td>' + UI.escape(wonText(r.savingVsTerm)) + '</td>' +
      '<td>' + UI.escape(signedWon(r.savingVsTerm)) + '</td>' +
      '</tr>');
    return rows.join('');
  }

  function ageRows(r) {
    var rows = [];
    for (var i = 0; i < r.ageOptions.length; i++) {
      var o = r.ageOptions[i];
      rows.push(
        '<tr' + (o.highlighted ? ' class="is-highlight"' : '') + '>' +
        '<td>' + UI.escape(o.label) + '</td>' +
        '<td>' + UI.escape(pctText(o.ratePct)) + '</td>' +
        '<td>' + UI.escape(wonText(o.annualTax)) + '</td>' +
        '<td>' + UI.escape(wonText(o.annualNet)) + '</td>' +
        '<td>' + UI.escape(wonText(o.totalTax)) + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  function thresholdText(r) {
    if (!r.valid) return '—';
    if (r.overLimit) {
      return '초과 (' + UI.won(r.annualPension) + '원 → 16.5% 또는 종합과세)';
    }
    return '이하 (' + UI.won(r.annualPension) + '원 → ' + pctText(r.pensionRatePct) + ')';
  }

  function summaryText(r) {
    if (!r || !r.valid) {
      return '연금저축·IRP 납입액을 입력하면 세액공제와 연말정산 환급 예상액, 연금수령·중도해지 세금을 비교합니다.';
    }
    var s = '총급여 ' + wonText(r.salary) + ' 기준 세액공제율 ' + r.creditRatePct + '%(소득세 ' + r.credit.bracket.incomePct +
      '% + 지방소득세 ' + r.credit.bracket.localPct + '%)가 적용되어, 연금저축 ' + wonText(r.savingsEligible) + ' + IRP ' + wonText(r.irpEligible) +
      ' = 공제대상 ' + wonText(r.eligible) + '에 대해 연말정산에서 ' + wonText(r.creditTotal) + '을 돌려받습니다. ';
    if (r.excess > 0) s += '한도를 넘은 ' + wonText(r.excess) + '은 세액공제 대상이 아닙니다. ';
    s += r.years + '년 납입하면 누적 환급액은 ' + wonText(r.creditTotalCumulative) + '입니다. ';
    s += '과세대상 잔액 ' + wonText(r.taxableBalance) + '(세액공제 받은 누적 원금 ' + wonText(r.eligibleTotal) + ' + 운용수익 ' + wonText(r.gain) + ')을 ';
    if (r.overLimit) {
      s += '연 ' + wonText(r.annualPension) + '씩 받으면 1,500만 원을 넘어 16.5% 분리과세(또는 종합과세)로 총 ' + wonText(r.pensionTotalTax) + '을 냅니다. ';
    } else {
      s += r.ageLabel.replace(/ · .*/, '') + '에 연금으로 받으면 연금소득세 ' + pctText(r.pensionRatePct) + '로 총 ' + wonText(r.pensionTotalTax) + '(연 ' + wonText(r.pensionAnnualTax) + '), ';
    }
    s += '중도해지하면 기타소득세 16.5%로 ' + wonText(r.terminationTax) + '을 냅니다. ';
    if (r.savingVsTerm > 0) s += '연금수령이 ' + wonText(r.savingVsTerm) + ' 유리합니다.';
    else if (r.savingVsTerm < 0) s += '중도해지가 ' + wonText(-r.savingVsTerm) + ' 유리합니다.';
    else s += '연금수령과 중도해지의 세금이 같습니다.';
    if (r.payoutYears > 0) s += ' 현재 잔액을 연 ' + wonText(r.annualPension) + '씩 받으면 약 ' + r.payoutYears + '년에 나눠 받습니다.';
    return s;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '총급여 ' + wonText(r.salary) + ' · 연금저축 ' + wonText(r.savings) + ' · IRP ' + wonText(r.irp) +
      ' · ' + r.years + '년 · 연금수령 ' + r.ageLabel.replace(/ · .*/, '') + ' · 연 ' + wonText(r.annualPension) +
      ' · 운용수익 ' + wonText(r.gain);
    lastSummary =
      '[세후지갑 연금저축·IRP 세액공제·수령세율 계산]\n' +
      '조건: ' + cond + '\n' +
      '· 적용 세액공제율: ' + r.creditRatePct + '% (소득세 ' + r.credit.bracket.incomePct + '% + 지방소득세 ' + r.credit.bracket.localPct + '%)\n' +
      '· 공제 대상 납입액: ' + wonText(r.eligible) + ' (납입 ' + wonText(r.contribution) + ', 한도 초과 ' + wonText(r.excess) + ')\n' +
      '· 연말정산 환급 예상액: ' + wonText(r.creditTotal) + ' (소득세 ' + wonText(r.creditIncomeTax) + ' + 지방소득세 ' + wonText(r.creditLocalTax) + ')\n' +
      '· ' + r.years + '년 누적 환급액: ' + wonText(r.creditTotalCumulative) + '\n' +
      '· 55세 이후 연금수령 세금: ' + wonText(r.pensionTotalTax) + ' (연 ' + wonText(r.pensionAnnualTax) + ', ' + pctText(r.pensionRatePct) + ')\n' +
      '· 중도해지 기타소득세: ' + wonText(r.terminationTax) + ' (16.5%)\n' +
      '· 연금수령 순절세: ' + signedWon(r.netPension) + ' · 중도해지 순손익: ' + signedWon(r.netTerm);

    lastCard = {
      title: '연금저축·IRP 세액공제·수령세율',
      subtitle: cond,
      headline: {
        label: '연말정산 환급 예상액 (세액공제)',
        value: wonText(r.creditTotal),
        sub: '공제대상 ' + wonText(r.eligible) + ' × ' + r.creditRatePct + '% · ' + r.years + '년 누적 ' + wonText(r.creditTotalCumulative)
      },
      rows: [
        { label: '적용 세액공제율', value: r.creditRatePct + '% (소득세 ' + r.credit.bracket.incomePct + '% + 지방 ' + r.credit.bracket.localPct + '%)' },
        { label: '연금저축 공제 대상', value: wonText(r.savingsEligible) },
        { label: 'IRP 공제 대상', value: wonText(r.irpEligible) },
        { label: '소득세 세액공제', value: wonText(r.creditIncomeTax) },
        { label: '지방소득세 세액공제', value: wonText(r.creditLocalTax) },
        { label: r.years + '년 누적 환급액', value: wonText(r.creditTotalCumulative) },
        { label: '55세 이후 연금수령 총 세금', value: wonText(r.pensionTotalTax) + ' (' + pctText(r.pensionRatePct) + ')' },
        { label: '중도해지 기타소득세 (16.5%)', value: wonText(r.terminationTax) },
        { label: '연금수령 순절세', value: signedWon(r.netPension) }
      ],
      notes: [
        '세액공제율은 총급여 5,500만 원 이하 16.5%, 초과 13.2%(지방소득세 포함)입니다. 연금저축 600만·연금저축+IRP 합산 900만 원 한도를 적용했습니다.',
        '연금수령 세금은 세액공제 받은 누적 원금과 운용수익(과세대상 잔액)에 나이별 연금소득세(5.5/4.4/3.3%)를 적용했고, 연 1,500만 원 초과 시 16.5% 분리과세(또는 종합과세)로 계산했습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    var r = Calc.pensionTaxCalc(readInput());
    last = r;
    setBadge(r);

    if (!r.valid) {
      UI.text('out-pt-hero', '—');
      UI.text('out-pt-hero-sub', '연금저축·IRP 납입액을 입력하면 연말정산 환급 예상액과 수령 세율을 계산합니다.');
      ['out-pt-eligible', 'out-pt-rate', 'out-pt-income-credit', 'out-pt-local-credit', 'out-pt-excess',
        'out-pt-credit-total', 'out-pt-pension-annual', 'out-pt-pension-tax', 'out-pt-term-tax',
        'out-pt-net-pension', 'out-pt-net-term', 'out-pt-threshold'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('pt-summary', summaryText(r));
      UI.html('pt-limit-body', '');
      UI.html('pt-bracket-body', '');
      UI.html('pt-compare-body', '');
      UI.html('pt-age-body', '');
      listWarnings('pt-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-pt-hero', wonText(r.creditTotal));
    UI.text('out-pt-hero-sub', '연금저축 ' + wonText(r.savingsEligible) + ' + IRP ' + wonText(r.irpEligible) +
      ' = 공제대상 ' + wonText(r.eligible) + ' × ' + r.creditRatePct + '% (소득세 ' + wonText(r.creditIncomeTax) +
      ' + 지방소득세 ' + wonText(r.creditLocalTax) + ')');
    UI.text('out-pt-eligible', wonText(r.eligible));
    UI.text('out-pt-rate', r.creditRatePct + '%');
    UI.text('out-pt-income-credit', wonText(r.creditIncomeTax));
    UI.text('out-pt-local-credit', wonText(r.creditLocalTax));
    UI.text('out-pt-excess', wonText(r.excess));
    UI.text('out-pt-credit-total', wonText(r.creditTotalCumulative));
    UI.text('out-pt-pension-annual', wonText(r.pensionAnnualTax));
    UI.text('out-pt-pension-tax', wonText(r.pensionTotalTax));
    UI.text('out-pt-term-tax', wonText(r.terminationTax));
    UI.text('out-pt-net-pension', signedWon(r.netPension));
    UI.text('out-pt-net-term', signedWon(r.netTerm));
    UI.text('out-pt-threshold', thresholdText(r));
    UI.text('pt-summary', summaryText(r));
    UI.html('pt-limit-body', limitRows(r));
    UI.html('pt-bracket-body', bracketRows(r));
    UI.html('pt-compare-body', compareRows(r));
    UI.html('pt-age-body', ageRows(r));
    listWarnings('pt-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('pt-form')) return;

    ['pt-salary', 'pt-savings', 'pt-irp', 'pt-gain', 'pt-annual'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    UI.bindNumberInput($('pt-years'), render);

    var form = $('pt-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'pension-tax.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-pension-tax-' + SHARE.stamp() + '.png'; },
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
