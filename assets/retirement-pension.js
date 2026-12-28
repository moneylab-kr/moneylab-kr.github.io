/* =========================================================
   퇴직연금 DB형 vs DC형 vs IRP 비교 계산기 (retirement-pension.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.retirementPensionCalc 하나로만 합니다.
   현재 연봉(월급)·근속 예정 연수·임금상승률·DC 운용수익률을 넣으면
   DB형·DC형 퇴직금과 손익분기 수익률, 퇴직소득세(근속연수공제·
   환산급여공제), 연금 수령 시 감면(30·40·50%), IRP 추가납입
   세액공제까지 한 화면에서 비교합니다.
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

  var PAY_MODES = ['annual', 'monthly'];

  /* ---------- 입력 읽기 ---------- */
  function readPayMode() {
    for (var i = 0; i < PAY_MODES.length; i++) {
      if (isChecked('rp-paymode-' + PAY_MODES[i])) return PAY_MODES[i];
    }
    return 'annual';
  }

  function readInput() {
    return {
      pay: val('rp-pay'),
      payMode: readPayMode(),
      years: val('rp-years'),
      wageGrowthPct: val('rp-growth'),
      returnPct: val('rp-return'),
      payoutAge: val('rp-payout-age'),
      payoutYears: val('rp-payout-years'),
      irpExtra: val('rp-irp')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      pay: String(val('rp-pay')),
      mode: readPayMode(),
      years: String(val('rp-years')),
      growth: String(val('rp-growth')),
      ret: String(val('rp-return')),
      age: String(val('rp-payout-age')),
      pyears: String(val('rp-payout-years')),
      irp: String(val('rp-irp'))
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.pay != null && q.pay !== '' && $('rp-pay')) {
      var p = UI.parse(q.pay);
      if (p >= 0) { setMoney('rp-pay', p); applied = true; }
    }
    if (q.mode === 'annual' || q.mode === 'monthly') {
      for (var i = 0; i < PAY_MODES.length; i++) {
        var mr = radioEl('rp-paymode-', PAY_MODES[i]);
        if (mr) mr.checked = (PAY_MODES[i] === q.mode);
      }
      applied = true;
    }
    var ints = [['years', 'rp-years', 1, 40], ['age', 'rp-payout-age', 55, 90], ['pyears', 'rp-payout-years', 1, 40]];
    for (var k = 0; k < ints.length; k++) {
      var key = ints[k][0], id = ints[k][1];
      if (q[key] != null && q[key] !== '' && $(id)) {
        var n = Math.round(UI.parse(q[key]));
        if (n >= 0) { $(id).value = String(n); applied = true; }
      }
    }
    var decs = [['growth', 'rp-growth', 20], ['ret', 'rp-return', 20]];
    for (var d = 0; d < decs.length; d++) {
      var dk = decs[d][0], did = decs[d][1], dmax = decs[d][2];
      if (q[dk] != null && q[dk] !== '' && $(did)) {
        var dv = UI.parse(q[dk]);
        if (dv >= 0) { $(did).value = String(Math.min(dv, dmax)); applied = true; }
      }
    }
    if (q.irp != null && q.irp !== '' && $('rp-irp')) {
      var ir = UI.parse(q.irp);
      if (ir >= 0) { setMoney('rp-irp', ir); applied = true; }
    }
    return applied;
  }

  function recoValues() {
    var pay = val('rp-pay');
    var annual = readPayMode() === 'monthly' ? pay * 12 : pay;
    return {
      salary: String(annual),
      income: String(annual),
      irp: String(val('rp-irp')),
      ret: String(val('rp-return')),
      age: String(val('rp-payout-age')),
      years: String(val('rp-years'))
    };
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function signedWon(n) {
    if (n > 0) return '+ ' + UI.won(n) + '원';
    if (n < 0) return '− ' + UI.won(Math.abs(n)) + '원';
    return '0원';
  }
  function pctText(n) { return (Math.round(n * 100) / 100) + '%'; }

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
    var el = $('out-rp-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) {
        if (r.verdictKey === 'dc' || r.verdictKey === 'db') el.classList.add('badge--safe');
        else if (r.verdictKey === 'equal') el.classList.add('badge--warn');
      }
    }
    el.textContent = (r && r.verdictKey !== 'none') ? r.verdict : '—';
  }

  function breakevenText(r) {
    if (!r.valid) return '—';
    if (r.breakevenPct === null) return '50% 초과';
    return pctText(r.breakevenPct);
  }

  /* ---------- 표 그리기 ---------- */
  function compareRows(r) {
    var t = [];
    function row(label, db, dc, cls) {
      t.push('<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' +
        UI.escape(db) + '</td><td>' + UI.escape(dc) + '</td></tr>');
    }
    row('예상 퇴직금 (세전)', wonText(r.db.lump), wonText(r.dc.lump), 'is-highlight');
    row('납입 원금 합계', '— (회사가 운용·보증)', wonText(r.dc.principal));
    row('운용수익', '—', wonText(r.dc.gain));
    row('퇴직소득세 (일시금 수령)', wonText(r.db.tax.totalTax), wonText(r.dc.tax.totalTax));
    row('세후 수령액 (일시금)', wonText(r.db.netLump), wonText(r.dc.netLump));
    row('연금 수령 감면 (' + r.reductionPct + '%)', '퇴직소득세 ' + wonText(r.db.pension.savedTax) + ' 절감', '퇴직소득세 ' + wonText(r.dc.pension.savedTax) + ' 절감');
    row('연금 수령 시 퇴직소득세', wonText(r.db.pension.totalTax), wonText(r.dc.pension.totalTax));
    row('세후 연금 수령액', wonText(r.db.pension.net), wonText(r.dc.pension.net));
    row('DC형 대비 차이 (세전)', signedWon(r.diff), '—');
    row('DC형 대비 차이 (세후·일시금)', signedWon(r.diffNetLump), '—');
    row('DC형 대비 차이 (세후·연금)', signedWon(r.diffNetPension), '—');
    return t.join('');
  }

  function pensionRows(r) {
    var rows = [];
    function add(label, pre, tax, net, cls) {
      rows.push('<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' +
        UI.escape(pre) + '</td><td>' + UI.escape(tax) + '</td><td>' + UI.escape(net) + '</td></tr>');
    }
    add('DB형 · 일시금 수령', wonText(r.db.lump), wonText(r.db.tax.totalTax), wonText(r.db.netLump));
    add('DB형 · IRP 이체 후 연금 수령 (' + r.reductionPct + '% 감면)', wonText(r.db.lump), wonText(r.db.pension.totalTax), wonText(r.db.pension.net));
    add('DC형 · 일시금 수령', wonText(r.dc.lump), wonText(r.dc.tax.totalTax), wonText(r.dc.netLump));
    add('DC형 · IRP 이체 후 연금 수령 (' + r.reductionPct + '% 감면)', wonText(r.dc.lump), wonText(r.dc.pension.totalTax), wonText(r.dc.pension.net));
    return rows.join('');
  }

  function irpRows(r) {
    var rows = [];
    function add(label, pre, tax, net, cls) {
      rows.push('<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' +
        UI.escape(pre) + '</td><td>' + UI.escape(tax) + '</td><td>' + UI.escape(net) + '</td></tr>');
    }
    add('IRP 추가납입 적립액 (' + r.years + '년 · 연 ' + wonText(r.irp.extra) + ')', wonText(r.irp.extraBalance), wonText(r.irp.extraTax) + ' (연금소득세 ' + r.irp.payoutTaxRatePct + '%)', wonText(r.irp.extraBalance - r.irp.extraTax));
    add('DC형 퇴직금 이체분 (' + r.years + '년 운용)', wonText(r.dc.lump), wonText(r.dc.pension.totalTax), wonText(r.dc.pension.net));
    add('IRP 합계 (이체분 + 추가납입) · 연금 수령', wonText(r.irp.total), wonText(r.irp.pensionTax), wonText(r.irp.net), 'is-highlight');
    add('IRP 세액공제 환급 합계 (' + r.years + '년, 소득세·지방세)', '—', '환급 ' + wonText(r.irp.creditTotal) + ' (' + r.irp.creditRatePct + '%)', '세액공제 포함 실효 ' + wonText(r.irp.netWithCredit));
    return rows.join('');
  }

  function yearlyRows(r) {
    var rows = [];
    for (var i = 0; i < r.dc.yearly.length; i++) {
      var y = r.dc.yearly[i];
      rows.push('<tr' + (i === r.dc.yearly.length - 1 ? ' class="is-highlight"' : '') + '>' +
        '<td>' + y.year + '년차</td>' +
        '<td>' + UI.escape(wonText(y.salary)) + '</td>' +
        '<td>' + UI.escape(wonText(y.contribution)) + '</td>' +
        '<td>' + UI.escape(wonText(y.balance)) + '</td></tr>');
    }
    return rows.join('');
  }

  /* ---------- 요약 문장 ---------- */
  function summaryText(r) {
    if (!r || !r.valid) {
      return '현재 연봉(또는 월급)을 입력하면 DB형·DC형·IRP를 비교합니다.';
    }
    var s = '연봉 ' + wonText(r.annualSalary) + ' · ' + r.years + '년 근속 · 임금상승 연 ' + pctText(r.wageGrowthPct) +
      ' · 운용수익 연 ' + pctText(r.returnPct) + ' 기준으로 DB형 퇴직금은 ' + wonText(r.db.lump) +
      ', DC형은 ' + wonText(r.dc.lump) + '입니다. ';
    if (r.diff > 0) {
      s += 'DC형이 ' + wonText(r.diff) + '(' + (r.diffPct >= 0 ? '+' : '') + pctText(r.diffPct) + ') 많고, 세후 일시금으로도 ' +
        wonText(r.diffNetLump) + ' 차이입니다. ';
    } else if (r.diff < 0) {
      s += 'DB형이 ' + wonText(-r.diff) + '(' + pctText(r.diffPct) + ') 많고, 세후 일시금으로도 ' + wonText(-r.diffNetLump) + ' 차이입니다. ';
    } else {
      s += '두 방식의 퇴직금이 같습니다. ';
    }
    if (r.breakevenPct === null) {
      s += '운용수익률 50% 이내에서는 DC형이 DB형을 넘지 못합니다. ';
    } else {
      s += '손익분기 수익률은 연 ' + pctText(r.breakevenPct) + '라, 가정한 ' + pctText(r.returnPct) +
        (r.returnPct >= r.breakevenPct ? '가 그보다 높아 DC형이 유리합니다. ' : '가 그보다 낮아 DB형이 유리합니다. ');
    }
    s += 'IRP로 옮겨 연금으로 받으면 연금수령 ' + r.payoutYears + '년차 기준 퇴직소득세 ' + r.reductionPct +
      '%가 감면되어 DB형 세금은 ' + wonText(r.db.tax.totalTax) + ' → ' + wonText(r.db.pension.totalTax) +
      ', DC형은 ' + wonText(r.dc.tax.totalTax) + ' → ' + wonText(r.dc.pension.totalTax) + '으로 줄어듭니다. ';
    if (r.irp.extra > 0) {
      s += 'IRP에 매년 ' + wonText(r.irp.extra) + '씩 ' + r.years + '년 넣으면 세액공제 ' + wonText(r.irp.creditTotal) +
        '와 함께 적립액 ' + wonText(r.irp.extraBalance) + '이 더해져, IRP 총액 ' + wonText(r.irp.total) +
        ' · 연금 수령 세후 ' + wonText(r.irp.net) + '이 됩니다.';
    } else {
      s += 'IRP 개인 추가납입을 입력하면 세액공제와 적립액을 함께 계산합니다.';
    }
    return s;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '연봉 ' + wonText(r.annualSalary) + ' · ' + r.years + '년 근속 · 임금상승 ' + pctText(r.wageGrowthPct) +
      ' · 운용 ' + pctText(r.returnPct) + ' · 연금 ' + r.payoutAge + '세 시작 ' + r.payoutYears + '년차 (' + r.reductionPct + '% 감면)' +
      ' · IRP 추가납입 연 ' + wonText(r.irp.extra);
    lastSummary =
      '[세후지갑 퇴직연금 DB형 vs DC형 비교]\n' +
      '조건: ' + cond + '\n' +
      '· DB형 예상 퇴직금: ' + wonText(r.db.lump) + ' (퇴직 직전 월급 ' + wonText(r.db.finalMonthly) + ' × ' + r.years + '년)\n' +
      '· DC형 예상 퇴직금: ' + wonText(r.dc.lump) + ' (납입 원금 ' + wonText(r.dc.principal) + ' + 운용수익 ' + wonText(r.dc.gain) + ')\n' +
      '· 차이(DC − DB): ' + signedWon(r.diff) + ' (' + pctText(r.diffPct) + ') · 판정: ' + r.verdict + '\n' +
      '· 손익분기 수익률: ' + breakevenText(r) + '\n' +
      '· 퇴직소득세(일시금): DB ' + wonText(r.db.tax.totalTax) + ' / DC ' + wonText(r.dc.tax.totalTax) + '\n' +
      '· 세후 일시금: DB ' + wonText(r.db.netLump) + ' / DC ' + wonText(r.dc.netLump) + '\n' +
      '· 연금 수령(' + r.reductionPct + '% 감면) 세후: DB ' + wonText(r.db.pension.net) + ' / DC ' + wonText(r.dc.pension.net) + '\n' +
      '· IRP 총 적립액: ' + wonText(r.irp.total) + ' · 연금 수령 세후 ' + wonText(r.irp.net) +
      ' · 세액공제 ' + wonText(r.irp.creditTotal) + ' 포함 시 ' + wonText(r.irp.netWithCredit);

    lastCard = {
      title: '퇴직연금 DB형 vs DC형 비교',
      subtitle: cond,
      headline: {
        label: '유리한 방식 · DC − DB 차이',
        value: r.verdict,
        sub: signedWon(r.diff) + ' (' + pctText(r.diffPct) + ') · 손익분기 ' + breakevenText(r)
      },
      rows: [
        { label: 'DB형 예상 퇴직금', value: wonText(r.db.lump) },
        { label: 'DC형 예상 퇴직금', value: wonText(r.dc.lump) },
        { label: '손익분기 수익률', value: breakevenText(r) + ' (가정 ' + pctText(r.returnPct) + ')' },
        { label: '퇴직소득세 (일시금)', value: 'DB ' + wonText(r.db.tax.totalTax) + ' / DC ' + wonText(r.dc.tax.totalTax) },
        { label: '세후 일시금', value: 'DB ' + wonText(r.db.netLump) + ' / DC ' + wonText(r.dc.netLump) },
        { label: '연금 수령 세후 (' + r.reductionPct + '% 감면)', value: 'DB ' + wonText(r.db.pension.net) + ' / DC ' + wonText(r.dc.pension.net) },
        { label: 'IRP 총 적립액', value: wonText(r.irp.total) },
        { label: 'IRP 세액공제 합계', value: wonText(r.irp.creditTotal) }
      ],
      notes: [
        'DB형은 퇴직 직전 월급 × 근속연수, DC형은 매년 연봉의 1/12을 적립해 연 운용수익률로 굴린 금액으로 단순화한 추정치입니다.',
        '퇴직소득세는 근속연수공제·환산급여공제·기본세율로 계산했고, IRP 연금 수령 감면율은 실제 연금수령 연차 기준(2026년)입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    var r = Calc.retirementPensionCalc(readInput());
    last = r;
    setBadge(r);

    if (!r.valid) {
      UI.text('out-rp-hero-label', '유리한 방식');
      UI.text('out-rp-hero', '—');
      UI.text('out-rp-hero-sub', '현재 연봉(또는 월급)을 입력하면 DB형·DC형을 비교합니다.');
      ['out-rp-db', 'out-rp-dc', 'out-rp-diff', 'out-rp-breakeven', 'out-rp-db-tax', 'out-rp-dc-tax',
        'out-rp-db-net', 'out-rp-dc-net'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('rp-summary', summaryText(r));
      UI.html('rp-compare-body', '');
      UI.html('rp-pension-body', '');
      UI.html('rp-irp-body', '');
      UI.html('rp-yearly-body', '');
      listWarnings('rp-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-rp-hero-label', '유리한 방식 · DC − DB 차이');
    UI.text('out-rp-hero', r.verdict);
    UI.text('out-rp-hero-sub', signedWon(r.diff) + ' (' + (r.diffPct >= 0 ? '+' : '') + pctText(r.diffPct) + ') · 손익분기 ' +
      breakevenText(r) + ' · 연금 수령 감면 ' + r.reductionPct + '%');
    UI.text('out-rp-db', wonText(r.db.lump));
    UI.text('out-rp-dc', wonText(r.dc.lump));
    UI.text('out-rp-diff', signedWon(r.diff));
    UI.text('out-rp-breakeven', breakevenText(r));
    UI.text('out-rp-db-tax', wonText(r.db.tax.totalTax));
    UI.text('out-rp-dc-tax', wonText(r.dc.tax.totalTax));
    UI.text('out-rp-db-net', wonText(r.db.netLump));
    UI.text('out-rp-dc-net', wonText(r.dc.netLump));
    UI.text('rp-summary', summaryText(r));
    UI.html('rp-compare-body', compareRows(r));
    UI.html('rp-pension-body', pensionRows(r));
    UI.html('rp-irp-body', irpRows(r));
    UI.html('rp-yearly-body', yearlyRows(r));
    listWarnings('rp-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('rp-form')) return;

    UI.bindNumberInput($('rp-pay'), render);
    UI.bindNumberInput($('rp-irp'), render);
    UI.bindDecimalInput($('rp-growth'), render);
    UI.bindDecimalInput($('rp-return'), render);
    UI.bindNumberInput($('rp-years'), render);
    UI.bindNumberInput($('rp-payout-age'), render);
    UI.bindNumberInput($('rp-payout-years'), render);

    var form = $('rp-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'retirement-pension.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-retirement-pension-' + SHARE.stamp() + '.png'; },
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
