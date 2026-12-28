/* =========================================================
   월세 세액공제 · 예상 환급액 · 전세대출 이자공제 비교 (rent-tax-credit.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.rentTaxCreditCalc 하나로만 합니다.
   2026년 귀속(2027년 초 연말정산): 총급여 8,000만 원·종합소득금액 7,000만 원 이하,
   공제율 17%(총급여 5,500만·종합소득 4,500만 원 이하) / 15%, 월세 연 1,000만 원 한도.
   전세대출은 주택임차차입금 원리금 상환액의 40%, 청약저축 공제와 합산 연 400만 원 한도.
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

  var HH_RADIOS = ['rt-hh-head', 'rt-hh-member', 'rt-hh-owner'];

  /* ---------- 입력 읽기 ---------- */
  function currentHousehold() {
    if (isChecked('rt-hh-member')) return 'member';
    if (isChecked('rt-hh-owner')) return 'owner';
    return 'head';
  }

  function readInput() {
    return {
      salary: val('rt-salary'),
      otherIncome: val('rt-other'),
      rentMonthly: val('rt-rent'),
      months: val('rt-months'),
      household: currentHousehold(),
      memberEligible: isChecked('rt-member-ok'),
      houseOk: isChecked('rt-house-ok'),
      threeKids: isChecked('rt-three-kids'),
      movedIn: isChecked('rt-moved-in'),
      age: val('rt-age'),
      taxDue: val('rt-taxdue'),
      jeonseRepay: val('rt-jeonse-repay'),
      jeonseSavings: val('rt-jeonse-savings'),
      marginalRate: $('rt-marginal') ? $('rt-marginal').value : 'auto'
    };
  }

  function contextParams() {
    return {
      salary: String(val('rt-salary')),
      other: String(val('rt-other')),
      rent: String(val('rt-rent')),
      months: String(val('rt-months')),
      household: currentHousehold(),
      member: isChecked('rt-member-ok') ? '1' : '0',
      house: isChecked('rt-house-ok') ? '1' : '0',
      kids: isChecked('rt-three-kids') ? '1' : '0',
      moved: isChecked('rt-moved-in') ? '1' : '0',
      age: String(val('rt-age')),
      taxdue: raw('rt-taxdue').trim() === '' ? '' : String(val('rt-taxdue')),
      jrepay: String(val('rt-jeonse-repay')),
      jsave: String(val('rt-jeonse-savings')),
      mr: $('rt-marginal') ? $('rt-marginal').value : 'auto'
    };
  }

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  function applyParams(q) {
    var applied = false;
    if (q.household === 'head' || q.household === 'member' || q.household === 'owner') {
      checkOnly(HH_RADIOS, q.household === 'member' ? 'rt-hh-member' : (q.household === 'owner' ? 'rt-hh-owner' : 'rt-hh-head'));
      applied = true;
    }
    var nums = [['salary', 'rt-salary', 0, 1000000000000], ['other', 'rt-other', 0, 1000000000000],
      ['rent', 'rt-rent', 0, 1000000000], ['months', 'rt-months', 1, 12], ['age', 'rt-age', 0, 100],
      ['taxdue', 'rt-taxdue', 0, 1000000000000], ['jrepay', 'rt-jeonse-repay', 0, 1000000000000],
      ['jsave', 'rt-jeonse-savings', 0, 4000000]];
    for (var i = 0; i < nums.length; i++) {
      var k = nums[i][0], id = nums[i][1], lo = nums[i][2], hi = nums[i][3];
      if (q[k] != null && q[k] !== '') {
        var v = UI.parse(q[k]);
        if (isFinite(v) && v >= lo && v <= hi && $(id)) {
          $(id).value = (id === 'rt-months' || id === 'rt-age') ? String(v) : UI.won(v);
          applied = true;
        }
      }
    }
    var bools = [['member', 'rt-member-ok'], ['house', 'rt-house-ok'], ['kids', 'rt-three-kids'], ['moved', 'rt-moved-in']];
    for (var b = 0; b < bools.length; b++) {
      if (q[bools[b][0]] != null && $(bools[b][1])) {
        $(bools[b][1]).checked = String(q[bools[b][0]]) === '1' || String(q[bools[b][0]]) === 'true';
        applied = true;
      }
    }
    if (q.mr != null && $('rt-marginal')) {
      var mr = String(q.mr);
      var okMr = (mr === 'auto') || /^(6|15|24|35|38|40|42|45)$/.test(mr);
      if (okMr) { $('rt-marginal').value = mr; applied = true; }
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.salary = String(last.salary);
      out.rentMonthly = String(last.rentMonthly);
      out.months = String(last.months);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n) { return n + '%'; }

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
    var el = $('out-rt-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.verdictKey === 'safe') el.classList.add('badge--safe');
        else if (r.verdictKey === 'warn') el.classList.add('badge--warn');
        else if (r.verdictKey === 'over') el.classList.add('badge--over');
      }
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function betterLabel(r) {
    if (r.better === 'rent') return '월세 세액공제';
    if (r.better === 'jeonse') return '전세대출 소득공제';
    if (r.better === 'tie') return '비슷함';
    return '—';
  }

  function buildNote(r) {
    var parts = [];
    if (!r.eligible) {
      parts.push('현재 입력 조건으로는 월세 세액공제 대상이 아닙니다. 아래 경고에서 해당 요건을 확인해 주세요.');
    } else {
      parts.push('총급여 ' + wonText(r.salary) + '·종합소득금액 ' + wonText(r.comprehensive) + ' 기준으로 공제율 ' + r.ratePct + '%가 적용됩니다.');
      parts.push('연간 월세 ' + wonText(r.annualRent) + ' 중 공제 대상 ' + wonText(r.cappedRent) + ' × ' + r.ratePct + '% = ' +
        wonText(r.credit) + '이 세액공제됩니다(소득세). 지방소득세 ' + wonText(r.localSave) + '까지 함께 줄어 지방소득세 포함 절세 효과는 ' +
        wonText(r.totalSave) + '입니다.');
      if (r.taxLimited) parts.push('다만 공제 전 결정세액이 ' + wonText(r.taxDue) + '이어서 실제 세액공제는 결정세액까지만 적용됩니다.');
    }
    if (r.hasJeonse) {
      parts.push('같은 조건에서 전세대출 원리금 ' + wonText(r.jeonse.repay) + '을 상환했다면 소득공제 ' + wonText(r.jeonse.deduct) +
        '(한계세율 ' + r.jeonse.marginalRatePct + '%)로 지방소득세 포함 ' + wonText(r.jeonse.total) + '을 절세합니다.');
      if (r.better === 'rent') parts.push('월세 세액공제가 ' + wonText(r.totalSave - r.jeonse.total) + ' 더 유리합니다.');
      else if (r.better === 'jeonse') parts.push('전세대출 소득공제가 ' + wonText(r.jeonse.total - r.totalSave) + ' 더 유리합니다.');
      else if (r.better === 'tie') parts.push('두 방식의 절세액이 같습니다.');
    } else if (r.eligible) {
      parts.push('전세대출 원리금 상환액을 넣으면 전세대출 소득공제(원리금의 40%, 연 400만 원 한도)와 절세액을 비교해 줍니다.');
    }
    if (r.eligible) {
      var nextLine = '2027년 1월 1일 이후 지급하는 월세부터는 한도가 연 1,400만 원으로 늘고 만 15~34세 청년은 소득과 관계없이 17%가 적용됩니다(2026.12.22 공포, 2027년 1월 1일 시행). 같은 월세 기준 2027년 지급분 예상 공제액은 ' +
        wonText(r.nextCredit) + '입니다.';
      parts.push(nextLine);
    }
    return parts.join(' ');
  }

  /* ---------- 표 ---------- */
  function calcBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var out = [];
    out.push(row('총급여', wonText(r.salary), '2026년 귀속 연말정산 기준'));
    out.push(row('근로소득공제', wonText(r.earnedDeduction), '소득세법 제47조'));
    out.push(row('근로소득금액', wonText(r.earnedIncome), '총급여 − 근로소득공제'));
    if (r.otherIncome > 0) out.push(row('근로 외 종합소득금액', wonText(r.otherIncome), '사업·기타·금융소득 등'));
    out.push(row('종합소득금액', wonText(r.comprehensive), '근로소득금액 + 근로 외 종합소득금액'));
    out.push(row('소득 요건', r.incomeOK ? '충족' : '미충족',
      '총급여 ' + (r.salaryOK ? '8,000만 원 이하' : '8,000만 원 초과') + ' · 종합소득금액 ' + (r.compOK ? '7,000만 원 이하' : '7,000만 원 초과')));
    out.push(row('공제율', r.eligible ? pctText(r.ratePct) : '대상 아님',
      r.eligible ? (r.ratePct === 17 ? '총급여 5,500만·종합소득 4,500만 원 이하' : '총급여 5,500만 초과 또는 종합소득 4,500만 원 초과') : '무주택·주택·전입신고·소득 요건 확인', 'is-highlight'));
    out.push(row('연간 월세', wonText(r.annualRent), '월세 ' + wonText(r.rentMonthly) + ' × ' + r.months + '개월'));
    out.push(row('공제 대상 월세', wonText(r.cappedRent), r.capApplied ? '연 1,000만 원 한도 적용' : '연 1,000만 원 한도 이내', 'is-highlight'));
    out.push(row('예상 세액공제 (소득세)', wonText(r.credit), '공제 대상 월세 × ' + (r.ratePct || 0) + '%', 'is-highlight'));
    if (r.taxDue > 0) out.push(row('공제 전 결정세액 한도', wonText(r.taxDue), r.taxLimited ? '결정세액까지만 공제 적용' : '결정세액 이내'));
    out.push(row('지방소득세 포함 절세', wonText(r.totalSave), '세액공제 × 1.1 (지방소득세 10%)'));
    out.push(row('2027년 지급분 예상', wonText(r.nextCredit), '한도 1,400만 원 · ' + (r.youth ? '청년 17%' : r.ratePct + '%')));
    return out.join('');
  }

  function rateBodyHtml(r) {
    var rows = [
      { label: '총급여 5,500만 원 이하 · 종합소득금액 4,500만 원 이하', rate: '17%', max: '170만 원', maxL: '187만 원', key: 17 },
      { label: '총급여 5,500만 원 초과~8,000만 원 이하 · 종합소득금액 7,000만 원 이하', rate: '15%', max: '150만 원', maxL: '165만 원', key: 15 },
      { label: '총급여 8,000만 원 초과 또는 종합소득금액 7,000만 원 초과', rate: '대상 아님', max: '0원', maxL: '0원', key: 0 }
    ];
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var cur = r.eligible ? (r.ratePct === rows[i].key) : (rows[i].key === 0 && !r.incomeOK);
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + UI.escape(rows[i].label) + '</td><td>' + rows[i].rate +
        '</td><td>' + rows[i].max + '</td><td>' + rows[i].maxL + '</td></tr>');
    }
    return out.join('');
  }

  function rentBodyHtml(r) {
    var cands = [30, 40, 50, 60, 70, 80, 84, 100];
    var curMan = Math.round(r.rentMonthly / 10000);
    if (curMan > 0 && cands.indexOf(curMan) < 0) { cands.push(curMan); cands.sort(function (a, b) { return a - b; }); }
    var out = [];
    for (var i = 0; i < cands.length; i++) {
      var m = cands[i];
      var annual = m * 10000 * 12;
      var capped = Math.min(annual, 10000000);
      var c17 = Math.round(capped * 0.17);
      var c15 = Math.round(capped * 0.15);
      var cur = m === curMan;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + m + '만 원' + (cur ? ' (입력)' : '') + '</td><td>' + UI.won(annual) +
        '원</td><td>' + UI.won(c17) + '원</td><td>' + UI.won(c15) + '원</td></tr>');
    }
    return out.join('');
  }

  function compareBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var j = r.jeonse;
    var out = [];
    out.push(row('전세대출 연 원리금 상환액', wonText(j.repay), '본인 명의 주택임차자금 대출'));
    out.push(row('원리금의 40%', wonText(j.raw), '원리금 상환액 × 40%'));
    out.push(row('청약저축 소득공제액', wonText(j.savings), '주택청약종합저축 납입액의 40%(최대 120만 원)'));
    out.push(row('합산 한도 잔여', wonText(j.capRemain), '연 400만 원 − 청약저축 공제액'));
    out.push(row('적용 소득공제액', wonText(j.deduct), j.capped ? '연 400만 원 합산 한도 적용' : '한도 이내', 'is-highlight'));
    out.push(row('한계세율', j.marginalRatePct + '%', r.marginalAuto ? '총급여 기준 자동 추정(근로소득공제·본인 기본공제만 반영)' : '직접 선택'));
    out.push(row('전세대출 절세액 (소득세)', wonText(j.income), '소득공제액 × 한계세율'));
    out.push(row('전세대출 절세액 (지방소득세 포함)', wonText(j.total), '소득세 + 지방소득세 10%'));
    out.push(row('월세 세액공제 절세액 (지방소득세 포함)', wonText(r.totalSave), '공제율 ' + (r.ratePct || 0) + '% · 결정세액 한도 반영', 'is-highlight'));
    out.push(row('유리한 쪽', betterLabel(r), '지방소득세 포함 절세액 비교', 'is-highlight'));
    return out.join('');
  }

  function clearOutputs() {
    ['out-rt-hero', 'out-rt-hero-sub', 'out-rt-rate', 'out-rt-rent', 'out-rt-annual', 'out-rt-comp',
      'out-rt-total', 'out-rt-next', 'out-rt-jeonse', 'out-rt-better'].forEach(function (id) { UI.text(id, '—'); });
    UI.html('rt-calc-body', '');
    UI.html('rt-rate-body', '');
    UI.html('rt-rent-body', '');
    UI.html('rt-compare-body', '');
  }

  function invalidNote(r) {
    if (r.reason === 'salary') return '총급여를 입력하면 공제율과 예상 환급액을 계산합니다(예: 연봉 4,500만 원 → 총급여 4,500만 원).';
    return '월세와 낸 개월 수를 입력하면 공제 대상 월세와 예상 세액공제를 계산합니다.';
  }

  function render() {
    var input = readInput();
    var r = Calc.rentTaxCreditCalc(input);
    last = r;
    setVerdictBadge(r);

    if (!r.valid) {
      clearOutputs();
      UI.text('rt-note', invalidNote(r));
      listWarnings('rt-warning', !!(r.reason === 'salary') ? ['총급여가 0원입니다. 총급여를 입력하세요.'] : ['월세 또는 개월 수가 0입니다.']);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-rt-hero-label', '예상 세액공제 (소득세)');
    UI.text('out-rt-hero', wonText(r.credit));
    UI.text('out-rt-hero-sub', r.eligible
      ? '공제율 ' + r.ratePct + '% · 지방소득세 포함 ' + wonText(r.totalSave) + ' 절세 · 연간 월세 ' + wonText(r.annualRent)
      : '입력 조건상 공제 대상이 아닙니다 — 아래 경고를 확인하세요');
    UI.text('out-rt-rate', r.eligible ? pctText(r.ratePct) : '대상 아님');
    UI.text('out-rt-rent', wonText(r.cappedRent));
    UI.text('out-rt-annual', wonText(r.annualRent));
    UI.text('out-rt-comp', wonText(r.comprehensive));
    UI.text('out-rt-total', wonText(r.totalSave));
    UI.text('out-rt-next', wonText(r.nextCredit));
    UI.text('out-rt-jeonse', r.hasJeonse ? wonText(r.jeonse.total) : '—');
    UI.text('out-rt-better', betterLabel(r));

    UI.html('rt-calc-body', calcBodyHtml(r));
    UI.html('rt-rate-body', rateBodyHtml(r));
    UI.html('rt-rent-body', rentBodyHtml(r));
    UI.html('rt-compare-body', compareBodyHtml(r));
    UI.text('rt-note', buildNote(r));
    listWarnings('rt-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '총급여 ' + wonText(r.salary) + ' · 월세 ' + wonText(r.rentMonthly) + ' × ' + r.months + '개월 · ' + r.verdictLabel;
    lastSummary =
      '[세후지갑 월세 세액공제]\n' +
      '조건: ' + cond + '\n' +
      '· 종합소득금액: ' + wonText(r.comprehensive) + '\n' +
      '· 공제율: ' + (r.eligible ? r.ratePct + '%' : '대상 아님') + '\n' +
      '· 공제 대상 월세: ' + wonText(r.cappedRent) + ' (연간 ' + wonText(r.annualRent) + ')\n' +
      '· 예상 세액공제(소득세): ' + wonText(r.credit) + '\n' +
      '· 지방소득세 포함 절세: ' + wonText(r.totalSave) + '\n' +
      '· 2027년 지급분 예상: ' + wonText(r.nextCredit) + '\n' +
      '· 전세대출 비교: ' + (r.hasJeonse ? ('전세대출 절세 ' + wonText(r.jeonse.total) + ' · 유리한 쪽 ' + betterLabel(r)) : '미입력');

    lastCard = {
      title: '월세 세액공제 · 예상 환급액',
      subtitle: cond,
      headline: {
        label: '예상 세액공제 (소득세)',
        value: wonText(r.credit),
        sub: r.eligible ? ('공제율 ' + r.ratePct + '% · 지방소득세 포함 ' + wonText(r.totalSave)) : '공제 대상 아님'
      },
      rows: [
        { label: '공제율', value: r.eligible ? r.ratePct + '%' : '대상 아님' },
        { label: '종합소득금액', value: wonText(r.comprehensive) },
        { label: '공제 대상 월세', value: wonText(r.cappedRent) },
        { label: '연간 월세', value: wonText(r.annualRent) },
        { label: '지방소득세 포함 절세', value: wonText(r.totalSave) },
        { label: '2027년 지급분 예상', value: wonText(r.nextCredit) }
      ],
      notes: [
        '조세특례제한법 제95조의2 — 2026년 귀속 기준 총급여 8,000만 원·종합소득금액 7,000만 원 이하, 공제율 17%·15%, 월세 연 1,000만 원 한도.',
        '전세대출은 소득세법 제52조 제4항 — 원리금 상환액의 40%, 청약저축 공제와 합산 연 400만 원 한도.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('rt-form');
    if (!form) return;

    ['rt-salary', 'rt-other', 'rt-rent', 'rt-taxdue', 'rt-jeonse-repay', 'rt-jeonse-savings'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['rt-months', 'rt-age'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    HH_RADIOS.concat(['rt-member-ok', 'rt-house-ok', 'rt-three-kids', 'rt-moved-in', 'rt-marginal']).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'rent-tax-credit.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-rent-tax-credit-' + SHARE.stamp() + '.png'; },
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
