/* =========================================================
   대환대출 갈아타기 손익분기 계산기 (refinance.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.refinanceCalc 하나로만 합니다.
   입력값 → 기존·새 대출 비교, 월 상환액 차이, 총 잔여 이자 절감액,
   초기 갈아타기 비용(중도상환수수료·인지세 50%·부대비용), 손익분기 회수 개월,
   갈아타기 유리/불리 판정, 결과 카드·공유.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastInput = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentMethod() {
    if (isChecked('ref-m-equal-principal')) return 'equalPrincipal';
    if (isChecked('ref-m-interest-only')) return 'interestOnly';
    return 'equalPayment';
  }

  function readInput() {
    return {
      balance: val('ref-balance'),
      oldRatePct: val('ref-old-rate'),
      newRatePct: val('ref-new-rate'),
      months: val('ref-months'),
      method: currentMethod(),
      prepayRatePct: val('ref-prepay-rate'),
      prepayWaived: isChecked('ref-waived'),
      prepayProrate: isChecked('ref-prorate'),
      elapsedMonths: val('ref-elapsed'),
      extraCost: val('ref-extra')
    };
  }

  function contextParams() {
    return {
      balance: String(val('ref-balance')),
      oldRate: String(val('ref-old-rate')),
      newRate: String(val('ref-new-rate')),
      months: String(val('ref-months')),
      method: currentMethod(),
      prepayRate: String(val('ref-prepay-rate')),
      prepayWaived: isChecked('ref-waived') ? '1' : '0',
      prepayProrate: isChecked('ref-prorate') ? '1' : '0',
      elapsed: String(val('ref-elapsed')),
      extra: String(val('ref-extra'))
    };
  }

  var METHOD_KEYS = ['equalPayment', 'equalPrincipal', 'interestOnly'];
  var METHOD_RADIOS = ['ref-m-equal-payment', 'ref-m-equal-principal', 'ref-m-interest-only'];

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  function applyBool(q, key, id) {
    if (q[key] != null && q[key] !== '' && $(id)) {
      var s = String(q[key]);
      $(id).checked = !(s === '0' || s === 'no' || s === 'false');
      return true;
    }
    return false;
  }

  function applyParams(q) {
    var applied = false;
    if (q.balance != null && q.balance !== '') { var v = UI.parse(q.balance); if (v >= 0) { $('ref-balance').value = UI.won(v); applied = true; } }
    if (q.oldRate != null && q.oldRate !== '') { var v2 = UI.parse(q.oldRate); if (v2 >= 0 && v2 <= 30) { $('ref-old-rate').value = String(v2); applied = true; } }
    if (q.newRate != null && q.newRate !== '') { var v3 = UI.parse(q.newRate); if (v3 >= 0 && v3 <= 30) { $('ref-new-rate').value = String(v3); applied = true; } }
    if (q.months != null && q.months !== '') { var v4 = Math.round(UI.parse(q.months)); if (v4 > 0) { $('ref-months').value = String(v4); applied = true; } }
    if (q.method != null && METHOD_KEYS.indexOf(String(q.method)) >= 0) {
      checkOnly(METHOD_RADIOS, 'ref-m-' + String(q.method).replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }));
      applied = true;
    }
    if (q.prepayRate != null && q.prepayRate !== '') { var v5 = UI.parse(q.prepayRate); if (v5 >= 0 && v5 <= 10) { $('ref-prepay-rate').value = String(v5); applied = true; } }
    if (applyBool(q, 'prepayWaived', 'ref-waived')) applied = true;
    if (applyBool(q, 'prepayProrate', 'ref-prorate')) applied = true;
    if (q.elapsed != null && q.elapsed !== '') { var v6 = Math.round(UI.parse(q.elapsed)); if (v6 >= 0) { $('ref-elapsed').value = String(v6); applied = true; } }
    if (q.extra != null && q.extra !== '') { var v7 = UI.parse(q.extra); if (v7 >= 0) { $('ref-extra').value = UI.won(v7); applied = true; } }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.balance = String(last.balance);
      out.oldRate = String(last.oldRatePct);
      out.newRate = String(last.newRatePct);
      out.months = String(last.months);
      out.method = last.method;
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 2 : d); }
  function savedText(n) {
    if (n > 0) return '+' + UI.won(n) + '원 (절감)';
    if (n < 0) return '-' + UI.won(Math.abs(n)) + '원 (증가)';
    return '0원';
  }
  function signedWon(n) { return (n < 0 ? '-' : '+') + UI.won(Math.abs(n)) + '원'; }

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
    var el = $('out-ref-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.verdict === 'good') el.classList.add('badge--safe');
        else if (r.verdict === 'same') el.classList.add('badge--warn');
        else el.classList.add('badge--over');
      }
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function breakEvenText(r) {
    if (!r.valid) return '—';
    if (r.breakEvenMonths === null) return '회수 불가';
    if (r.breakEvenMonths === 0) return '즉시 (0개월)';
    return r.breakEvenMonths + '개월';
  }

  function buildNote(r) {
    var parts = [];
    parts.push(r.methodLabel + ' 기준으로 기존 대출(' + pctText(r.oldRatePct, 2) + ')과 새 대출(' + pctText(r.newRatePct, 2) + ')을 같은 잔액·남은 ' + r.months + '개월로 다시 계산했습니다.');
    parts.push('총 잔여 이자: 기존 ' + wonText(r.oldPlan.totalInterest) + ' → 새 대출 ' + wonText(r.newPlan.totalInterest) + ' (절감 ' + signedWon(r.totalInterestSaved) + ').');
    if (r.prepayWaived) {
      parts.push('중도상환수수료는 면제(0원)로 두었습니다.');
    } else if (r.prepayFee > 0) {
      parts.push('중도상환수수료 = 잔액 × ' + pctText(r.prepayRatePct, 2) + ' × ' + r.feeInfo.remainingDays + '일 ÷ ' + r.feeInfo.feePeriodDays + '일' +
        (r.prepayProrate ? ' (3년 부과기간 중 남은 ' + Math.round(r.feeInfo.ratioPct) + '%)' : ' (잔여기간 비례 미적용)') + ' = ' + wonText(r.prepayFee) + '.');
    } else {
      parts.push('중도상환수수료는 0원입니다(3년 경과 또는 부과기간 종료).');
    }
    parts.push('인지세는 ' + r.stamp.label + ' 중 차주 50% = ' + wonText(r.stampShare) + ', 설정·말소 등 부대비용 ' + wonText(r.extraCost) + '을 더해 초기 갈아타기 비용은 ' + wonText(r.upfrontCost) + '입니다.');
    if (r.verdict === 'good') {
      parts.push('순이익 ' + signedWon(r.netSavings) + '으로 갈아타기가 유리합니다. 초기 비용은 갈아탄 뒤 ' + r.breakEvenMonths + '개월째에 회수됩니다.');
    } else if (r.verdict === 'same') {
      parts.push('순이익이 0원으로 이득과 비용이 같습니다.');
    } else if (r.totalInterestSaved <= 0) {
      parts.push('새 금리가 기존 금리보다 낮지 않아 이자 절감이 없습니다. 갈아타지 않는 편이 낫습니다.');
    } else {
      parts.push('초기 비용이 이자 절감액보다 커서 남은 기간 안에 비용을 회수하지 못합니다. 기존 대출을 유지하는 편이 낫습니다.');
    }
    return parts.join(' ');
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '잔액 ' + wonText(r.balance) + ' · 기존 ' + pctText(r.oldRatePct, 2) + ' → 새 ' + pctText(r.newRatePct, 2) +
      ' · 남은 ' + r.months + '개월 · ' + r.methodLabel + ' · 중도상환수수료 ' + (r.prepayWaived ? '면제' : pctText(r.prepayRatePct, 2) + (r.prepayProrate ? ' 잔여기간 비례' : ' 전액'));

    lastSummary =
      '[세후지갑 대환대출 갈아타기 손익분기]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + r.verdictLabel + (r.breakEvenMonths !== null ? ' · 손익분기 ' + (r.breakEvenMonths === 0 ? '즉시' : r.breakEvenMonths + '개월') : ' · 회수 불가') + '\n' +
      '· 월 상환액 차이(첫 달): ' + savedText(r.monthlyDiffFirst) + ' · 월 평균 차이: ' + savedText(r.monthlyDiffAvg) + '\n' +
      '· 총 잔여 이자 절감액: ' + signedWon(r.totalInterestSaved) + '\n' +
      '· 초기 갈아타기 비용: ' + wonText(r.upfrontCost) + ' (중도상환수수료 ' + wonText(r.prepayFee) + ' + 인지세 차주 50% ' + wonText(r.stampShare) + ' + 부대비용 ' + wonText(r.extraCost) + ')\n' +
      '· 순이익: ' + signedWon(r.netSavings);

    lastCard = {
      title: '대환대출 갈아타기 손익분기',
      subtitle: cond,
      headline: {
        label: '손익분기 회수 개월',
        value: breakEvenText(r),
        sub: r.verdictLabel + ' · 순이익 ' + signedWon(r.netSavings) + ' · 월 상환액 ' + savedText(r.monthlyDiffFirst)
      },
      rows: [
        { label: '판정', value: r.verdictLabel },
        { label: '기존 월 상환액 (첫 달)', value: wonText(r.oldPlan.firstPayment) },
        { label: '새 월 상환액 (첫 달)', value: wonText(r.newPlan.firstPayment) },
        { label: '월 상환액 차이', value: savedText(r.monthlyDiffFirst) },
        { label: '총 잔여 이자 절감액', value: wonText(r.totalInterestSaved) },
        { label: '초기 갈아타기 비용', value: wonText(r.upfrontCost) },
        { label: '순이익 (절감 − 비용)', value: signedWon(r.netSavings) },
        { label: '손익분기 회수 개월', value: breakEvenText(r) }
      ],
      notes: [
        '중도상환수수료는 3년(1,095일) 부과기간 중 남은 일수 비례로 계산했고, 인지세는 약정서 기재금액 구간별 정액의 차주 50%입니다.',
        '설정비(등록면허세·법무사·감정평가)는 은행 부담이 일반적이라 부대비용에는 국민주택채권 할인·근저당 말소 등 차주 부담만 넣었습니다. 실제 약정 조건과 금융회사 고지액을 확인하세요.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function compareBodyHtml(r) {
    var o = r.oldPlan, n = r.newPlan;
    function row(label, a, b, diff) {
      return '<tr><td>' + UI.escape(label) + '</td><td>' + UI.escape(a) + '</td><td>' + UI.escape(b) +
        '</td><td>' + UI.escape(diff == null ? '—' : diff) + '</td></tr>';
    }
    var out = [];
    out.push(row('금리 (연)', pctText(r.oldRatePct, 2), pctText(r.newRatePct, 2), r.rateDiffPct === 0 ? '—' : (r.rateDiffPct > 0 ? '-' : '+') + pctText(Math.abs(r.rateDiffPct), 2) + 'p'));
    out.push(row('상환 방식', r.methodLabel, r.methodLabel, '—'));
    out.push(row('월 상환액 (첫 달)', wonText(o.firstPayment), wonText(n.firstPayment), savedText(r.monthlyDiffFirst)));
    out.push(row('월 평균 상환액', wonText(o.avgPayment), wonText(n.avgPayment), savedText(r.monthlyDiffAvg)));
    out.push(row('마지막 달 상환액', wonText(o.lastPayment), wonText(n.lastPayment), savedText(r.monthlyDiffLast)));
    out.push(row('총 상환액 (남은 기간)', wonText(o.totalPayment), wonText(n.totalPayment), signedWon(r.totalPaymentSaved)));
    out.push(row('총 잔여 이자', wonText(o.totalInterest), wonText(n.totalInterest), signedWon(r.totalInterestSaved)));
    out.push(row('남은 기간', r.months + '개월 (' + (Math.round(r.months / 12 * 10) / 10) + '년)', r.months + '개월', '—'));
    return out.join('');
  }

  function costBodyHtml(r) {
    var feeDetail;
    if (r.prepayWaived) feeDetail = '면제 선택';
    else if (r.prepayFee <= 0) feeDetail = '부과기간 종료·3년 경과로 0원';
    else feeDetail = '잔액 × ' + pctText(r.prepayRatePct, 2) + ' × ' + r.feeInfo.remainingDays + '일 ÷ ' + r.feeInfo.feePeriodDays + '일' +
      (r.prepayProrate ? ' (잔여 ' + Math.round(r.feeInfo.ratioPct) + '%)' : ' (비례 미적용)');
    var stampDetail = r.stamp.label + ' 총액 ' + wonText(r.stamp.total) + '의 차주 50%';
    return '' +
      '<tr><td>중도상환수수료</td><td>' + UI.escape(wonText(r.prepayFee)) + '</td><td>' + UI.escape(feeDetail) + '</td></tr>' +
      '<tr><td>인지세 (차주 50%)</td><td>' + UI.escape(wonText(r.stampShare)) + '</td><td>' + UI.escape(stampDetail) + '</td></tr>' +
      '<tr><td>설정·말소 등 부대비용</td><td>' + UI.escape(wonText(r.extraCost)) + '</td><td>국민주택채권 할인·근저당 말소·법무사 보수 등 직접 입력</td></tr>' +
      '<tr class="is-highlight"><td><strong>초기 갈아타기 비용 합계</strong></td><td><strong>' + UI.escape(wonText(r.upfrontCost)) + '</strong></td><td>총 잔여 이자 절감액 ' + UI.escape(signedWon(r.totalInterestSaved)) + '</td></tr>';
  }

  function breakEvenBodyHtml(r) {
    if (!r.cumulativeRows.length) return '';
    var wanted = [1, 3, 6, 12, 24, 36, 48, 60, 84, 120, r.months];
    if (r.breakEvenMonths !== null && r.breakEvenMonths > 0) wanted.push(r.breakEvenMonths);
    var picked = [];
    for (var i = 0; i < wanted.length; i++) {
      var m = wanted[i];
      if (m >= 1 && m <= r.months && picked.indexOf(m) < 0) picked.push(m);
    }
    picked.sort(function (a, b) { return a - b; });
    var html = [];
    for (var k = 0; k < picked.length; k++) {
      var m2 = picked[k];
      var c = r.cumulativeRows[m2 - 1];
      var remain = r.upfrontCost - c.cumulative;
      var cls = m2 === r.breakEvenMonths ? ' class="is-highlight"' : '';
      html.push('<tr' + cls + '><td>' + m2 + '개월</td><td>' + UI.escape(wonText(c.saved)) + '</td><td>' + UI.escape(wonText(c.cumulative)) +
        '</td><td>' + (remain > 0 ? UI.escape(wonText(remain) + ' 남음') : '<strong>회수 완료 (' + UI.escape(signedWon(-remain)) + ')</strong>') + '</td></tr>');
    }
    return html.join('');
  }

  function render() {
    var input = readInput();
    var r = Calc.refinanceCalc(input);
    last = r;
    lastInput = input;

    setVerdictBadge(r);

    if (!r.valid) {
      UI.text('out-ref-label', '손익분기 회수 개월');
      UI.text('out-ref-be', '—');
      UI.text('out-ref-be-sub', '기존 대출 잔액과 남은 기간을 입력하면 갈아타기 손익분기를 계산합니다.');
      ['out-ref-old-monthly', 'out-ref-new-monthly', 'out-ref-monthly-diff', 'out-ref-interest-saved', 'out-ref-upfront', 'out-ref-net'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('ref-compare-body', '');
      UI.html('ref-cost-body', '');
      UI.html('ref-be-body', '');
      UI.text('ref-note', '기존 대출 잔액·금리·남은 기간과 새 금리, 중도상환수수료를 넣으면 월 상환액 차이와 손익분기 회수 개월을 바로 보여줍니다.');
      listWarnings('ref-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-ref-label', '손익분기 회수 개월');
    UI.text('out-ref-be', breakEvenText(r));
    UI.text('out-ref-be-sub',
      '월 상환액 ' + savedText(r.monthlyDiffFirst) + ' · 총 잔여 이자 ' + signedWon(r.totalInterestSaved) +
      ' · 초기 비용 ' + wonText(r.upfrontCost) + ' · 순이익 ' + signedWon(r.netSavings));
    UI.text('out-ref-old-monthly', wonText(r.oldPlan.firstPayment));
    UI.text('out-ref-new-monthly', wonText(r.newPlan.firstPayment));
    UI.text('out-ref-monthly-diff', savedText(r.monthlyDiffFirst));
    UI.text('out-ref-interest-saved', wonText(r.totalInterestSaved));
    UI.text('out-ref-upfront', wonText(r.upfrontCost));
    UI.text('out-ref-net', signedWon(r.netSavings));

    UI.html('ref-compare-body', compareBodyHtml(r));
    UI.html('ref-cost-body', costBodyHtml(r));
    UI.html('ref-be-body', breakEvenBodyHtml(r));
    UI.text('ref-note', buildNote(r));
    listWarnings('ref-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('ref-form')) return;

    ['ref-balance', 'ref-extra'].forEach(function (id) { UI.bindNumberInput($(id), render); });
    ['ref-old-rate', 'ref-new-rate', 'ref-prepay-rate'].forEach(function (id) { UI.bindDecimalInput($(id), render); });
    ['ref-months', 'ref-elapsed'].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener('input', function () {
          var digits = String(el.value || '').replace(/[^0-9]/g, '').slice(0, 3);
          var next = digits ? String(parseInt(digits, 10)) : '';
          if (next !== el.value) el.value = next;
          render();
        });
      }
    });
    var form = $('ref-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    METHOD_RADIOS.concat(['ref-waived', 'ref-prorate']).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'refinance.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-refinance-' + SHARE.stamp() + '.png'; },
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
