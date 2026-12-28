/* =========================================================
   주택임대소득세 — 1·2·3주택 비과세 · 간주임대료 · 분리과세 14% vs 종합과세
   (rental-income-tax.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.rentalTaxCalc 로만 합니다.
   - 1주택: 국내 기준시가 12억 이하 비과세 (12억 초과·국외는 월세 과세)
   - 2주택: 월세 과세, 기준시가 12억 초과 2채 + 보증금 12억 초과일 때 간주임대료 (2026년 귀속 신설)
   - 3주택 이상: 월세 과세, 비소형주택 3채 이상 + 보증금 3억 초과분 간주임대료
   - 간주임대료 = (보증금 − 3억) × 60% × 3.1% (소득세법 시행규칙 제23조 제1항)
   - 분리과세(총수입 2,000만 이하 선택): 미등록 50%·200만, 등록 60%·400만, 14%
   - 종합과세: 필요경비율(단순 42.6%·기준 20.2%) 합산 6~45%
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function selectValue(id) { var el = $(id); return el ? String(el.value || '') : ''; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentHouses() {
    if (isChecked('rt-houses-1')) return '1';
    if (isChecked('rt-houses-3')) return '3';
    return '2';
  }

  function readInput() {
    return {
      houses: currentHouses(),
      over12: !isChecked('rt-over12-n'),
      highTwo: !isChecked('rt-hightwo-n'),
      nonSmall: !isChecked('rt-nonsmall-n'),
      rent: val('rt-rent'),
      deposit: val('rt-deposit'),
      registered: !isChecked('rt-reg-n'),
      otherIncome: val('rt-other'),
      deductions: val('rt-deduct'),
      expenseRate: val('rt-exprate'),
      reduction: selectValue('rt-reduction')
    };
  }

  function contextParams() {
    var i = readInput();
    return {
      houses: i.houses,
      over12: i.over12 ? '1' : '0',
      highTwo: i.highTwo ? '1' : '0',
      nonSmall: i.nonSmall ? '1' : '0',
      rent: String(Math.round(i.rent)),
      deposit: String(Math.round(i.deposit)),
      registered: i.registered ? '1' : '0',
      other: String(Math.round(i.otherIncome)),
      deduct: String(Math.round(i.deductions)),
      expr: String(Math.round(i.expenseRate * 100) / 100),
      reduction: i.reduction || 'none'
    };
  }

  function setRadio(yesId, noId, on) {
    if ($(yesId)) $(yesId).checked = !!on;
    if ($(noId)) $(noId).checked = !on;
  }

  function applyParams(q) {
    var applied = false;
    if (q.houses === '1' || q.houses === '2' || q.houses === '3') {
      if ($('rt-houses-1')) $('rt-houses-1').checked = (q.houses === '1');
      if ($('rt-houses-2')) $('rt-houses-2').checked = (q.houses === '2');
      if ($('rt-houses-3')) $('rt-houses-3').checked = (q.houses === '3');
      applied = true;
    }
    if (q.over12 != null && q.over12 !== '') { setRadio('rt-over12-y', 'rt-over12-n', q.over12 === '1' || q.over12 === 'true'); applied = true; }
    if (q.highTwo != null && q.highTwo !== '') { setRadio('rt-hightwo-y', 'rt-hightwo-n', q.highTwo === '1' || q.highTwo === 'true'); applied = true; }
    if (q.nonSmall != null && q.nonSmall !== '') { setRadio('rt-nonsmall-y', 'rt-nonsmall-n', !(q.nonSmall === '0' || q.nonSmall === 'false')); applied = true; }
    if (q.registered != null && q.registered !== '') { setRadio('rt-reg-y', 'rt-reg-n', q.registered === '1' || q.registered === 'true'); applied = true; }
    if (q.rent != null && q.rent !== '') {
      var r = UI.parse(q.rent);
      if (isFinite(r) && $('rt-rent')) { $('rt-rent').value = UI.won(Math.max(0, r)); applied = true; }
    }
    if (q.deposit != null && q.deposit !== '') {
      var d = UI.parse(q.deposit);
      if (isFinite(d) && $('rt-deposit')) { $('rt-deposit').value = UI.won(Math.max(0, d)); applied = true; }
    }
    if (q.other != null && q.other !== '') {
      var o = UI.parse(q.other);
      if (isFinite(o) && $('rt-other')) { $('rt-other').value = UI.won(Math.max(0, o)); applied = true; }
    }
    if (q.deduct != null && q.deduct !== '') {
      var dd = UI.parse(q.deduct);
      if (isFinite(dd) && $('rt-deduct')) { $('rt-deduct').value = UI.won(Math.max(0, dd)); applied = true; }
    }
    if (q.expr != null && q.expr !== '') {
      var er = UI.parse(q.expr);
      if (isFinite(er) && $('rt-exprate')) { $('rt-exprate').value = String(Math.max(0, Math.min(100, er))); applied = true; }
    }
    if (q.reduction && ['none', 'short1', 'short2', 'long1', 'long2'].indexOf(String(q.reduction)) >= 0) {
      if ($('rt-reduction')) { $('rt-reduction').value = String(q.reduction); applied = true; }
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.rent = String(last.rent);
      out.deposit = String(last.deposit);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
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

  function row(label, value, detail, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
  }

  function choiceLabel(r) {
    if (r.choice === 'separate') return '분리과세';
    if (r.choice === 'comprehensive') return '종합과세';
    if (r.choice === 'onlyComprehensive') return '종합과세만 가능';
    return '—';
  }

  function calcRows(r) {
    var out = [];
    out.push(row('보유 주택 수 (부부 합산)', r.housesLabel, r.houses === 1 ? (r.over12 ? '기준시가 12억 초과 또는 국외 주택' : '국내 기준시가 12억 이하') : (r.houses === 2 ? (r.highTwo ? '기준시가 12억 초과 주택 2채' : '고가주택 2채 아님') : (r.nonSmall ? '소형주택을 뺀 주택 3채 이상' : '소형주택을 빼면 3채 미만'))));
    out.push(row('과세 월세 수입', wonText(r.taxableRent), r.exempt ? '1주택 비과세 (기준시가 12억 이하·국내)' : (r.houses === 1 ? '기준시가 12억 초과 주택 월세' : '월세 전액 과세')));
    out.push(row('간주임대료', wonText(r.deemedRent), r.deemedEligible ? '(보증금 ' + wonText(r.deposit) + ' − 3억 원) × 60% × 3.1%' : (r.houses === 1 ? '1주택 보증금 비과세' : (r.houses === 2 ? '2주택 보증금 — 기준시가 12억 초과 2채·보증금 12억 초과일 때만 과세' : '보증금 3억 원 이하 또는 비소형 3채 미만 — 비과세'))));
    out.push(row('총수입금액', wonText(r.totalIncome), '과세 월세 + 간주임대료 · 2,000만 원 이하면 분리과세 선택 가능', 'is-highlight'));
    if (r.exempt) {
      out.push(row('과세 여부', '비과세', '1주택(국내 기준시가 12억 원 이하)의 월세·보증금은 주택임대소득 비과세', 'is-highlight'));
      return out.join('');
    }
    if (r.totalIncome <= 0) {
      out.push(row('과세 여부', '과세대상 없음', '과세되는 월세·간주임대료가 없습니다', 'is-highlight'));
      return out.join('');
    }
    out.push(row('분리과세 — 필요경비', wonText(r.sep.expense), (r.registered ? '등록임대 60%' : '미등록 50%') + '(수입금액 기준)'));
    out.push(row('분리과세 — 기본공제', wonText(r.sep.extraDeduction), r.sep.extraDeduction > 0 ? (r.registered ? '등록 400만 원' : '미등록 200만 원') + ' (다른 종합소득금액 2,000만 원 이하)' : '다른 종합소득금액 2,000만 원 초과 — 공제 없음'));
    out.push(row('분리과세 — 과세표준', wonText(r.sep.base), '총수입 − 필요경비 − 기본공제'));
    out.push(row('분리과세 — 산출세액 (14%)', wonText(r.sep.grossTax), '과세표준 × 14%'));
    if (r.sep.reductionTax > 0) out.push(row('소형주택 임대사업자 감면', wonText(r.sep.reductionTax), r.reductionLabel + ' (' + r.sep.reductionPct + '%)'));
    out.push(row('분리과세 — 결정세액', wonText(r.sep.decidedTax), '산출세액 − 감면세액'));
    out.push(row('분리과세 — 지방소득세', wonText(r.sep.localTax), '결정세액 × 10%'));
    if (r.sep.ruralTax > 0) out.push(row('분리과세 — 농어촌특별세', wonText(r.sep.ruralTax), '감면세액 × 20%'));
    out.push(row('분리과세 합계', wonText(r.sep.total), r.separateEligible ? '결정세액 + 지방소득세 + 농특세' : '총수입 2,000만 원 초과 — 선택 불가', 'is-highlight'));
    out.push(row('종합과세 — 필요경비율', r.comp.expenseRatePct + '%', '단순경비율 42.6% (일반주택) · 기준경비율 20.2% 등 입력값'));
    out.push(row('종합과세 — 임대 소득금액', wonText(r.comp.rentalIncome), '총수입 × (1 − ' + r.comp.expenseRatePct + '%)'));
    out.push(row('종합과세 — 합산 과세표준', wonText(r.comp.combinedBase), '다른 종합소득 ' + wonText(r.otherIncome) + ' + 임대 소득금액 − 소득공제 ' + wonText(r.deductions)));
    out.push(row('종합과세 — 임대분 추가 소득세', wonText(r.comp.additionalTax), '합산 결정세액(표준세액공제 7만 원 반영) − 다른 소득만의 결정세액'));
    out.push(row('종합과세 — 지방소득세', wonText(r.comp.localTax), '추가 소득세 × 10%'));
    out.push(row('종합과세 합계', wonText(r.comp.total), '임대소득에 붙는 추가 부담', 'is-highlight'));
    out.push(row('선택', choiceLabel(r), r.totalIncome > 20000000 ? '총수입 2,000만 원 초과 — 종합과세만 가능' : (r.diff > 0 ? '유리한 쪽 선택 시 ' + wonText(r.diff) + ' 절약' : '세액 차이 없음'), 'is-highlight'));
    out.push(row('예상 총 납부세액', wonText(r.chosenTotal), '지방소득세 포함 · ' + choiceLabel(r), 'is-highlight'));
    return out.join('');
  }

  function sepTableRows(r) {
    var out = [];
    for (var i = 0; i < r.sepTable.length; i++) {
      var t = r.sepTable[i];
      var cur = t.rent === r.totalIncome;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + wonText(t.rent) + (cur ? ' (입력 총수입)' : '') + '</td><td>' + wonText(t.unregBase) +
        '</td><td>' + wonText(t.unregTotal) + '</td><td>' + wonText(t.regBase) + '</td><td>' + wonText(t.regTotal) + '</td></tr>');
    }
    return out.join('');
  }

  function buildNote(r) {
    if (r.exempt) {
      return '1주택(국내 기준시가 12억 원 이하)의 월세·보증금은 주택임대소득 비과세입니다. 월세 ' + wonText(r.rent) + ' · 보증금 ' + wonText(r.deposit) + ' 모두 과세되지 않습니다.';
    }
    if (r.totalIncome <= 0) {
      return '과세되는 월세·간주임대료가 없어 낼 세금이 0원입니다. ' + (r.houses === 2 ? '2주택 보증금은 기준시가 12억 원 초과 주택 2채이면서 보증금 합계가 12억 원을 넘을 때만 간주임대료가 붙습니다.' : '보증금 합계가 3억 원 이하이면 간주임대료가 없습니다.');
    }
    var text = r.housesLabel + ' · 과세 월세 ' + wonText(r.taxableRent) + ' + 간주임대료 ' + wonText(r.deemedRent) + ' = 총수입 ' + wonText(r.totalIncome) + '입니다. ';
    if (r.totalIncome > 20000000) {
      text += '총수입이 연 2,000만 원을 넘어 종합과세만 가능하며, 임대분 추가 세액은 ' + wonText(r.comp.total) + '(지방소득세 포함)입니다.';
    } else {
      text += '분리과세 ' + wonText(r.sep.total) + ' vs 종합과세 ' + wonText(r.comp.total) + ' 중 ' + choiceLabel(r) + '가 유리해, 예상 총 납부세액은 ' + wonText(r.chosenTotal) + '입니다.';
    }
    return text;
  }

  function clearOutputs() {
    ['out-rt-hero', 'out-rt-hero-sub', 'out-rt-total-income', 'out-rt-rent', 'out-rt-deemed', 'out-rt-sep',
      'out-rt-comp', 'out-rt-better', 'out-rt-diff'].forEach(function (id) { UI.text(id, '—'); });
    UI.html('rt-calc-body', '');
    UI.html('rt-sep-body', '');
  }

  function render() {
    var input = readInput();
    var r = Calc.rentalTaxCalc(input);
    last = r;
    setVerdictBadge(r);

    if (!r.valid) {
      clearOutputs();
      UI.text('rt-note', '월세 수입과 보증금을 입력하면 과세 여부와 분리과세·종합과세 중 유리한 쪽을 계산합니다.');
      listWarnings('rt-warning', ['입력값을 확인하세요.']);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-rt-hero', wonText(r.chosenTotal));
    UI.text('out-rt-hero-sub', r.housesLabel + ' · 총수입 ' + wonText(r.totalIncome) + ' (월세 ' + wonText(r.taxableRent) + ' + 간주임대료 ' + wonText(r.deemedRent) + ') · ' + r.verdictLabel);
    UI.text('out-rt-total-income', wonText(r.totalIncome));
    UI.text('out-rt-rent', wonText(r.taxableRent));
    UI.text('out-rt-deemed', wonText(r.deemedRent));
    UI.text('out-rt-sep', r.separateEligible ? wonText(r.sep.total) : '선택 불가');
    UI.text('out-rt-comp', wonText(r.comp.total));
    UI.text('out-rt-better', choiceLabel(r));
    UI.text('out-rt-diff', r.diff > 0 ? wonText(r.diff) : '0원');

    UI.html('rt-calc-body', calcRows(r));
    UI.html('rt-sep-body', sepTableRows(r));
    UI.text('rt-note', buildNote(r));
    listWarnings('rt-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.housesLabel + ' · ' + (r.registered ? '등록임대' : '미등록') + ' · 월세 연 ' + wonText(r.rent) + ' · 보증금 ' + wonText(r.deposit) +
      ' · 다른 소득 ' + wonText(r.otherIncome);
    lastSummary =
      '[세후지갑 주택임대소득세]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + r.verdictLabel + '\n' +
      '· 과세 월세: ' + wonText(r.taxableRent) + '\n' +
      '· 간주임대료: ' + wonText(r.deemedRent) + '\n' +
      '· 총수입금액: ' + wonText(r.totalIncome) + '\n' +
      '· 분리과세 세액: ' + (r.separateEligible ? wonText(r.sep.total) : '선택 불가') + '\n' +
      '· 종합과세 세액(임대분): ' + wonText(r.comp.total) + '\n' +
      '· 유리한 방법: ' + choiceLabel(r) +
      ' (지방소득세 포함 차이 ' + wonText(r.diff) + ')\n' +
      '· 예상 총 납부세액: ' + wonText(r.chosenTotal);

    lastCard = {
      title: '주택임대소득세',
      subtitle: cond,
      headline: {
        label: '예상 총 납부세액 (지방세 포함)',
        value: wonText(r.chosenTotal),
        sub: r.verdictLabel + ' · 총수입 ' + wonText(r.totalIncome) + ' (월세 ' + wonText(r.taxableRent) + ' + 간주임대료 ' + wonText(r.deemedRent) + ')'
      },
      rows: [
        { label: '과세 월세', value: wonText(r.taxableRent) },
        { label: '간주임대료', value: wonText(r.deemedRent) },
        { label: '총수입금액', value: wonText(r.totalIncome) },
        { label: '분리과세 세액', value: r.separateEligible ? wonText(r.sep.total) : '선택 불가' },
        { label: '종합과세 세액 (임대분)', value: wonText(r.comp.total) },
        { label: '유리한 방법', value: choiceLabel(r) }
      ],
      notes: [
        '소득세법 제12조·제25조·제64조의2, 시행령 제53조·제122조의2, 시행규칙 제23조(정기예금이자율 3.1%). ' +
          (r.registered ? '등록임대 60%·400만 원' : '미등록 50%·200만 원') + ', 분리과세 14%, 지방소득세 10%, 농어촌특별세(감면 시) 20%.',
        '2026년 귀속(2027년 5월 신고) 기준. 장부·증빙에 따른 실제 경비, 건강보험료, 사업자등록 미이행 가산세 등은 반영하지 않은 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('rt-form');
    if (!form) return;

    UI.bindNumberInput($('rt-rent'), render);
    UI.bindNumberInput($('rt-deposit'), render);
    UI.bindNumberInput($('rt-other'), render);
    UI.bindNumberInput($('rt-deduct'), render);
    UI.bindDecimalInput($('rt-exprate'), render);

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['rt-houses-1', 'rt-houses-2', 'rt-houses-3', 'rt-over12-y', 'rt-over12-n', 'rt-hightwo-y', 'rt-hightwo-n',
      'rt-nonsmall-y', 'rt-nonsmall-n', 'rt-reg-y', 'rt-reg-n'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });
    if ($('rt-reduction')) $('rt-reduction').addEventListener('change', render);

    if (SHARE) {
      SHARE.init({
        page: 'rental-income-tax.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-rental-income-tax-' + SHARE.stamp() + '.png'; },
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
