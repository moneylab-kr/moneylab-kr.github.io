/* =========================================================
   설 세뱃돈·용돈 예산 계산기 (seollal-allowance.html) — 26차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.seollalAllowanceCalc 로만 합니다.
   - ① 주는 돈(자녀·조카·부모님·기타 + 차례·음식·선물비) ② 받는 세뱃돈 차감 순지출
   - ③ 미성년 자녀 직계존속 증여재산공제 10년 2,000만 원(성년 5,000만 원) 한도와 예상 증여세
     (상증법 제53조·제47조②·제56조·제26조·제55조②·제68조·제69조②)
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

  var MONEY_FIELDS = [
    ['childAmt', 'sa-child-amt'], ['childN', 'sa-child-n'],
    ['nephewAmt', 'sa-nephew-amt'], ['nephewN', 'sa-nephew-n'],
    ['elderAmt', 'sa-elder-amt'], ['elderN', 'sa-elder-n'],
    ['other', 'sa-other'], ['food', 'sa-food'], ['giftCost', 'sa-giftcost'],
    ['receive', 'sa-receive'], ['giftThis', 'sa-gift-this'], ['giftPrior', 'sa-gift-prior']
  ];

  function currentMinor() { return isChecked('sa-minor-no') ? 'adult' : 'minor'; }

  function currentInput() {
    return {
      childAmt: val('sa-child-amt'), childCount: val('sa-child-n'),
      nephewAmt: val('sa-nephew-amt'), nephewCount: val('sa-nephew-n'),
      elderAmt: val('sa-elder-amt'), elderCount: val('sa-elder-n'),
      otherAmt: val('sa-other'), foodCost: val('sa-food'), giftCost: val('sa-giftcost'),
      receiveAmt: val('sa-receive'), minor: currentMinor(),
      giftThis: val('sa-gift-this'), giftPrior: val('sa-gift-prior')
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      childAmt: String(Math.round(i.childAmt)), childN: String(Math.round(i.childCount)),
      nephewAmt: String(Math.round(i.nephewAmt)), nephewN: String(Math.round(i.nephewCount)),
      elderAmt: String(Math.round(i.elderAmt)), elderN: String(Math.round(i.elderCount)),
      other: String(Math.round(i.otherAmt)), food: String(Math.round(i.foodCost)), giftCost: String(Math.round(i.giftCost)),
      receive: String(Math.round(i.receiveAmt)), minor: i.minor,
      giftThis: String(Math.round(i.giftThis)), giftPrior: String(Math.round(i.giftPrior))
    };
  }

  function applyParams(q) {
    var applied = false;
    for (var i = 0; i < MONEY_FIELDS.length; i++) {
      var key = MONEY_FIELDS[i][0], id = MONEY_FIELDS[i][1];
      if (q[key] == null || q[key] === '') continue;
      var n = UI.parse(q[key]);
      if (isFinite(n) && n >= 0 && $(id)) { $(id).value = UI.won(n); applied = true; }
    }
    if (q.minor === 'minor' || q.minor === 'adult') {
      var r = $(q.minor === 'adult' ? 'sa-minor-no' : 'sa-minor-yes');
      if (r) r.checked = true;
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
      if (r) el.classList.add(r.verdictKey === 'over' ? 'badge--over' : (r.verdictKey === 'warn' ? 'badge--warn' : 'badge--safe'));
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function budgetRows(r) {
    var out = [];
    out.push('<tr><td>자녀 세뱃돈</td><td>1인당 ' + wonText(r.childAmt) + ' × ' + r.childCount + '명</td><td class="is-num">' + wonText(r.childTotal) + '</td></tr>');
    out.push('<tr><td>조카 세뱃돈</td><td>1인당 ' + wonText(r.nephewAmt) + ' × ' + r.nephewCount + '명</td><td class="is-num">' + wonText(r.nephewTotal) + '</td></tr>');
    out.push('<tr><td>부모님·조부모 용돈</td><td>1인당 ' + wonText(r.elderAmt) + ' × ' + r.elderCount + '명</td><td class="is-num">' + wonText(r.elderTotal) + '</td></tr>');
    out.push('<tr><td>기타 친척·이웃 세뱃돈</td><td>합계</td><td class="is-num">' + wonText(r.otherAmt) + '</td></tr>');
    out.push('<tr class="is-highlight"><td>주는 세뱃돈·용돈 합계</td><td>—</td><td class="is-num">' + wonText(r.giveTotal) + '</td></tr>');
    out.push('<tr><td>차례·명절 음식비</td><td>—</td><td class="is-num">' + wonText(r.foodCost) + '</td></tr>');
    out.push('<tr><td>선물·답례품 비용</td><td>—</td><td class="is-num">' + wonText(r.giftCost) + '</td></tr>');
    out.push('<tr class="is-highlight"><td>설 지출 예산</td><td>주는 돈 + 차례·선물비</td><td class="is-num">' + wonText(r.eventTotal) + '</td></tr>');
    out.push('<tr><td>받는 세뱃돈</td><td>차감</td><td class="is-num">' + (r.receiveAmt > 0 ? '−' + wonText(r.receiveAmt) : '0원') + '</td></tr>');
    out.push('<tr class="is-highlight"><td>순지출</td><td>설 지출 예산 − 받는 세뱃돈</td><td class="is-num">' + wonText(r.netCost) + '</td></tr>');
    return out.join('');
  }

  function taxRows(r) {
    var out = [];
    var bt = r.bracket;
    out.push('<tr><td>증여재산공제 한도</td><td class="is-num">' + wonText(r.limit) + '</td><td>' + (r.minor ? '미성년 직계존속 10년 합산(상증법 제53조)' : '성년 직계존속 10년 합산(상증법 제53조)') + '</td></tr>');
    out.push('<tr><td>10년 합산 증여재산</td><td class="is-num">' + wonText(r.aggregate) + '</td><td>이번 설 ' + wonText(r.giftThis) + ' + 이전 증여 ' + wonText(r.priorIncluded) + (r.priorExcluded ? ' (1,000만 원 미만 합산 제외)' : '') + '</td></tr>');
    out.push('<tr class="is-highlight"><td>한도 잔여액</td><td class="is-num">' + wonText(r.remaining) + '</td><td>한도 − 합산 증여재산</td></tr>');
    out.push('<tr><td>과세표준</td><td class="is-num">' + wonText(r.over) + '</td><td>한도 초과분</td></tr>');
    out.push('<tr><td>세율</td><td class="is-num">' + bt.ratePct + '%</td><td>' + UI.escape(bt.label) + '</td></tr>');
    out.push('<tr><td>산출세액</td><td class="is-num">' + wonText(r.computedTax) + '</td><td>' + (r.over > 0 && bt.belowMin ? '과세표준 50만 원 미만은 과세하지 않음' : '과세표준 × 세율 − 누진공제') + '</td></tr>');
    out.push('<tr><td>신고세액공제</td><td class="is-num">' + (r.filingCredit > 0 ? '−' + wonText(r.filingCredit) : '0원') + '</td><td>기한 내 신고 시 산출세액의 3%</td></tr>');
    out.push('<tr class="is-highlight"><td>예상 증여세</td><td class="is-num">' + wonText(r.payable) + '</td><td>기납부세액 공제 미반영</td></tr>');
    return out.join('');
  }

  function render() {
    var r = Calc.seollalAllowanceCalc(currentInput());
    last = r;
    setBadge('out-sa-verdict', r);
    UI.text('out-sa-hero', wonText(r.eventTotal));
    UI.text('out-sa-hero-sub', '주는 돈 ' + wonText(r.giveTotal) + ' + 차례·선물 ' + wonText(r.careCost) + ' · 받는 세뱃돈 ' + wonText(r.receiveAmt) + ' 차감 순지출 ' + wonText(r.netCost));
    UI.text('out-sa-give', wonText(r.giveTotal));
    UI.text('out-sa-care', wonText(r.careCost));
    UI.text('out-sa-receive', wonText(r.receiveAmt));
    UI.text('out-sa-net', wonText(r.netCost));
    UI.text('out-sa-avg', wonText(r.avgPerPerson));
    UI.text('out-sa-limit', wonText(r.limit));
    UI.text('out-sa-aggregate', wonText(r.aggregate));
    UI.text('out-sa-remaining', wonText(r.remaining));
    UI.text('out-sa-tax', wonText(r.payable));
    UI.html('sa-budget-body', budgetRows(r));
    UI.html('sa-tax-body', taxRows(r));
    UI.text('sa-note', '2027년 설날 2월 7일(일) · ' + (r.minor ? '미성년' : '성년') + ' 직계존속 증여재산공제 10년 합산 ' + wonText(r.limit) +
      ' (상증법 제53조) · 합산 1,000만 원 이상(제47조②) · 세율 제56조·제26조 · 신고기한 3개월(제68조) · 신고세액공제 3%(제69조②) · 참고용 추정치입니다.');
    listWarnings('sa-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r) { lastSummary = ''; lastCard = null; return; }
    var cond = '자녀 ' + r.childCount + '명 · 조카 ' + r.nephewCount + '명 · 부모님·조부모 ' + r.elderCount + '명 · ' + (r.minor ? '미성년' : '성년');
    lastSummary =
      '[세후지갑 설 세뱃돈·용돈 예산]\n' +
      '조건: ' + cond + '\n' +
      '· 주는 세뱃돈·용돈: ' + wonText(r.giveTotal) + ' (자녀 ' + wonText(r.childTotal) + ' · 조카 ' + wonText(r.nephewTotal) + ' · 부모님·조부모 ' + wonText(r.elderTotal) + ' · 기타 ' + wonText(r.otherAmt) + ')\n' +
      '· 차례·음식·선물비: ' + wonText(r.careCost) + ' → 설 지출 예산 ' + wonText(r.eventTotal) + '\n' +
      '· 받는 세뱃돈: ' + wonText(r.receiveAmt) + ' → 순지출 ' + wonText(r.netCost) + '\n' +
      '· 증여재산공제 한도(10년): ' + wonText(r.limit) + ' · 10년 합산 증여재산 ' + wonText(r.aggregate) + ' · 잔여 ' + wonText(r.remaining) + '\n' +
      '· 예상 증여세: ' + wonText(r.payable) + ' (' + r.verdictLabel + ')';
    lastCard = {
      title: '설 세뱃돈·용돈 예산',
      subtitle: cond + ' · 설 지출 예산 ' + wonText(r.eventTotal),
      headline: {
        label: '설 지출 예산 (순지출 ' + wonText(r.netCost) + ')', value: wonText(r.eventTotal),
        sub: '주는 돈 ' + wonText(r.giveTotal) + ' · 차례·선물 ' + wonText(r.careCost) + ' · 받는 세뱃돈 ' + wonText(r.receiveAmt)
      },
      rows: [
        { label: '주는 세뱃돈·용돈 합계', value: wonText(r.giveTotal) },
        { label: '차례·음식·선물비', value: wonText(r.careCost) },
        { label: '받는 세뱃돈', value: wonText(r.receiveAmt) },
        { label: '순지출', value: wonText(r.netCost) },
        { label: '증여재산공제 한도 (10년)', value: wonText(r.limit) },
        { label: '한도 잔여액', value: wonText(r.remaining) },
        { label: '예상 증여세', value: wonText(r.payable) }
      ],
      notes: [
        '증여재산공제는 상증법 제53조(미성년 직계존속 10년 2,000만 원), 세율은 제56조·제26조, 신고기한은 제68조(3개월).',
        '세뱃돈·용돈은 사회통념상 인정되는 범위에서 실제로 쓰면 비과세(상증법 제46조 제5호). 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('sa-form');
    if (!form) return;

    ['sa-child-amt', 'sa-child-n', 'sa-nephew-amt', 'sa-nephew-n', 'sa-elder-amt', 'sa-elder-n',
      'sa-other', 'sa-food', 'sa-giftcost', 'sa-receive', 'sa-gift-this', 'sa-gift-prior'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['sa-minor-yes', 'sa-minor-no'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'seollal-allowance.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-seollal-allowance-' + SHARE.stamp() + '.png'; },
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
