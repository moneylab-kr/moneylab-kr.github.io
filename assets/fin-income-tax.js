/* =========================================================
   금융소득종합과세(연 2,000만 원 초과) 추가 세금 계산기 (fin-income-tax.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.finIncomeTaxCalc 하나로만 합니다.
   이자·배당 합계가 2,000만 원을 넘으면 전체 금융소득이 종합과세 대상이 되어
   15.4% 원천징수로 끝났을 때와 비교해 추가 납부(환급) 액을 보여줍니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function setMoney(id, v) { if ($(id)) $(id).value = UI.won(v); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readMode() {
    if (isChecked('ft-mode-direct')) return 'direct';
    if (isChecked('ft-mode-none')) return 'none';
    return 'salary';
  }

  function readInput() {
    return {
      interest: val('ft-interest'),
      dividendDomestic: val('ft-div-domestic'),
      dividendForeign: val('ft-div-foreign'),
      grossUp: isChecked('ft-grossup'),
      otherIncomeMode: readMode(),
      salaryGross: val('ft-salary'),
      dependents: selected('ft-deps') || '1',
      otherTaxBase: val('ft-otherbase')
    };
  }

  /* ---------- 공유 링크 ---------- */
  var MONEY = [
    ['interest', 'ft-interest'], ['dividendDomestic', 'ft-div-domestic'],
    ['dividendForeign', 'ft-div-foreign'], ['salary', 'ft-salary'], ['otherbase', 'ft-otherbase']
  ];

  function contextParams() {
    return {
      interest: val('ft-interest'),
      dividendDomestic: val('ft-div-domestic'),
      dividendForeign: val('ft-div-foreign'),
      grossup: isChecked('ft-grossup') ? '1' : '0',
      mode: readMode(),
      salary: val('ft-salary'),
      deps: selected('ft-deps') || '1',
      otherbase: val('ft-otherbase')
    };
  }

  function syncMode() {
    var mode = readMode();
    if ($('ft-panel-salary')) $('ft-panel-salary').hidden = mode !== 'salary';
    if ($('ft-panel-direct')) $('ft-panel-direct').hidden = mode !== 'direct';
  }

  function applyParams(q) {
    var applied = false;
    for (var i = 0; i < MONEY.length; i++) {
      var key = MONEY[i][0], id = MONEY[i][1];
      if (q[key] == null || q[key] === '' || !$(id)) continue;
      var v = UI.parse(q[key]);
      if (v < 0) continue;
      setMoney(id, v);
      applied = true;
    }
    if (q.grossup === '1' || q.grossup === '0') { $('ft-grossup').checked = q.grossup === '1'; applied = true; }
    if (q.mode === 'salary' || q.mode === 'direct' || q.mode === 'none') {
      var rid = q.mode === 'direct' ? 'ft-mode-direct' : (q.mode === 'none' ? 'ft-mode-none' : 'ft-mode-salary');
      if ($(rid)) { $(rid).checked = true; applied = true; }
    }
    if (q.deps != null && q.deps !== '' && $('ft-deps')) {
      var d = String(Math.round(UI.parse(q.deps)));
      if (['1', '2', '3', '4', '5', '6'].indexOf(d) >= 0) { $('ft-deps').value = d; applied = true; }
    }
    syncMode();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.interest = String(last.interest);
      out.salary = String(last.salaryGross);
      out.finTotal = String(last.actualFin);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 1 : d); }
  function signedWon(n) {
    if (n > 0) return '+ ' + UI.won(n) + '원';
    if (n < 0) return '− ' + UI.won(Math.abs(n)) + '원';
    return '0원';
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
    var el = $('out-ft-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) el.classList.add(r.aggregated ? 'badge--over' : 'badge--safe');
    }
    el.textContent = (r && r.valid) ? r.verdict : '—';
  }

  function heroLabel(r) {
    if (!r || !r.valid) return '추가 납부(환급) 예상 세액';
    if (!r.aggregated) return '추가 납부·환급 예상 세액';
    if (r.diff > 0) return '종합과세 시 추가 납부 예상 세액';
    if (r.diff < 0) return '종합과세 시 예상 환급액';
    return '추가 납부·환급 없음';
  }

  function heroValue(r) {
    if (!r || !r.valid) return '—';
    if (!r.aggregated) return '0원';
    if (r.diff > 0) return '+ ' + UI.won(r.diff) + '원';
    if (r.diff < 0) return UI.won(-r.diff) + '원 환급';
    return '0원';
  }

  function heroSub(r) {
    if (!r || !r.valid) return '이자·배당소득을 입력하면 계산합니다.';
    if (!r.aggregated) {
      return '2,000만 원 이하 → 15.4% 원천징수 ' + wonText(r.withholding) + '으로 분리과세 종결';
    }
    return '금융소득 ' + wonText(r.actualFin) + ' · ' + r.methodLabel + ' · 실효세율 ' + pctText(r.effectiveFinRatePct, 1);
  }

  function thresholdText(r) {
    if (r.aggregated) return wonText(r.overThreshold) + ' 초과';
    return wonText(r.remainingToThreshold) + ' 여유';
  }

  function bracketRows(r) {
    var afterBase = (r.aggregated && r.method === 'aggregate') ? r.aggregateBase : r.otherTaxBase;
    var rows = [
      ['다른 종합소득만', wonText(r.otherTaxBase), r.bracketBefore.label, pctText(r.bracketBefore.ratePct, 0)],
      [r.aggregated ? '금융소득 합산 후' : '금융소득 합산 안 함', wonText(afterBase), r.bracketAfter.label, pctText(r.bracketAfter.ratePct, 0)]
    ];
    return rows.map(function (row, idx) {
      return '<tr' + (idx === 1 ? ' class="is-highlight"' : '') + '><td>' + UI.escape(row[0]) + '</td><td>' +
        UI.escape(row[1]) + '</td><td>' + UI.escape(row[2]) + '</td><td>' + UI.escape(row[3]) + '</td></tr>';
    }).join('');
  }

  function compareRows(r) {
    var rows = [];
    if (r.aggregated) {
      rows.push(['산출세액', wonText(r.calcTax), wonText(r.withholding), r.method === 'aggregate' ? '제62조 비교과세 — 종합과세 방식' : '제62조 비교과세 — 분리과세 방식']);
      if (r.grossUpAmount > 0) {
        rows.push(['배당세액공제 (Gross-up)', '− ' + wonText(r.dividendCredit), '—', '가산액 ' + wonText(r.grossUpAmount) + ' 한도']);
      }
      rows.push(['세액공제 (근로·표준)', '− ' + wonText(r.wageCredit + r.standardCredit), '—', r.salaryGross > 0 ? '근로소득세액공제 ' + wonText(r.wageCredit) + ' 포함' : '표준세액공제 ' + wonText(r.standardCredit)]);
      rows.push(['결정세액 (소득세)', wonText(r.determined), '—', '산출세액 − 배당·세액공제']);
      rows.push(['지방소득세 (10%)', wonText(r.localTax), '—', '결정세액 × 10%']);
      rows.push(['총 세액 (다른 소득 포함)', wonText(r.totalWithFin), wonText(r.withholding), '분리과세는 15.4% 원천징수로 종결']);
      rows.push(['금융소득이 늘린 세금', wonText(r.financeTaxBurden), '—', '다른 소득만 있을 때 ' + wonText(r.baseTotal) + ' 대비']);
      rows.push([r.diff >= 0 ? '추가 납부 / 환급' : '추가 납부 / 환급', signedWon(r.diff), '0원', r.diff > 0 ? '5월 종합소득세 신고 때 납부' : (r.diff < 0 ? '이미 15.4% 뗀 세금에서 돌려받음' : '원천징수와 같음')]);
    } else {
      rows.push(['금융소득 합계', wonText(r.actualFin), wonText(r.actualFin), '2,000만 원 이하']);
      rows.push(['분리과세 세금 (15.4%)', '—', wonText(r.withholding), '소득세 14% + 지방소득세 1.4%']);
      rows.push(['추가 납부 / 환급', '—', '0원', '원천징수로 납세의무 종결']);
    }
    return rows.map(function (row, idx) {
      var hl = idx === rows.length - 1 ? ' class="is-highlight"' : '';
      return '<tr' + hl + '><td>' + UI.escape(row[0]) + '</td><td>' + UI.escape(row[1]) + '</td><td>' +
        UI.escape(row[2]) + '</td><td>' + UI.escape(row[3]) + '</td></tr>';
    }).join('');
  }

  function detailRows(r) {
    var rows = [];
    rows.push(['이자소득 (세전)', wonText(r.interest)]);
    rows.push(['국내 배당소득 (세전)', wonText(r.dividendDomestic)]);
    rows.push(['해외 배당소득 (세전)', wonText(r.dividendForeign)]);
    rows.push(['금융소득 합계', wonText(r.actualFin)]);
    rows.push(['2,000만 원 기준', r.aggregated ? wonText(r.overThreshold) + ' 초과 → 종합과세 대상' : wonText(r.remainingToThreshold) + ' 여유 → 분리과세 종결']);
    if (r.mode === 'salary' && r.salaryGross > 0) {
      rows.push(['근로 총급여', wonText(r.salaryGross)]);
      rows.push(['근로소득공제', '− ' + wonText(r.earnedDeduction)]);
      rows.push(['기본공제 (' + r.dependents + '명)', '− ' + wonText(r.personalDeduction)]);
      rows.push(['4대보험료 소득공제(추정)', '− ' + wonText(r.salaryInsurance.total)]);
      rows.push(['다른 종합소득 과세표준 (추정)', wonText(r.otherTaxBase)]);
    } else if (r.mode === 'direct') {
      rows.push(['다른 종합소득 과세표준 (직접 입력)', wonText(r.otherTaxBase)]);
    }
    if (r.grossUpAmount > 0) {
      rows.push(['배당가산 (Gross-up 10%)', '+' + wonText(r.grossUpAmount) + ' (' + wonText(r.grossUpBase) + ' × 10%)']);
      rows.push(['과세에 반영되는 금융소득', wonText(r.financialIncomeForTax)]);
    }
    if (r.aggregated) {
      rows.push(['① 종합과세 방식 산출세액', wonText(r.compareA) + ' (2,000만 원×14% + ' + wonText(r.aggregateBase) + '×기본세율)']);
      rows.push(['② 분리과세 방식 산출세액', wonText(r.compareB) + ' (금융소득×14% + 다른 소득×기본세율)']);
      rows.push(['적용 산출세액 (①·② 중 큰 금액)', wonText(r.calcTax)]);
      rows.push(['배당세액공제', '− ' + wonText(r.dividendCredit)]);
      rows.push(['세액공제 (' + (r.salaryGross > 0 ? '근로 ' + wonText(r.wageCredit) + ' + ' : '') + '표준 ' + wonText(r.standardCredit) + ')', '− ' + wonText(r.wageCredit + r.standardCredit)]);
      rows.push(['결정세액', wonText(r.determined)]);
      rows.push(['지방소득세 10%', wonText(r.localTax)]);
      rows.push(['총 세액 (다른 소득 포함)', wonText(r.totalWithFin)]);
      rows.push(['금융소득 15.4% 기납부세액', wonText(r.withholding)]);
      rows.push([r.diff >= 0 ? '5월 추가 납부 예상' : '5월 환급 예상', signedWon(r.diff)]);
    } else {
      rows.push(['15.4% 원천징수 세금', wonText(r.withholding)]);
    }
    return rows.map(function (row, idx) {
      var hl = idx === rows.length - 1 ? ' style="font-weight:750;color:var(--accent-dark)"' : '';
      return '<tr><td>' + UI.escape(row[0]) + '</td><td' + hl + '>' + UI.escape(row[1]) + '</td></tr>';
    }).join('');
  }

  function summaryText(r) {
    if (!r || !r.valid) return '이자·배당소득(세전)을 입력하면 2,000만 원 초과 여부와 추가 납부(환급) 세액을 계산합니다.';
    if (!r.aggregated) {
      return '금융소득 ' + wonText(r.actualFin) + '은 2,000만 원 이하라 15.4% 원천징수 ' + wonText(r.withholding) +
        '으로 분리과세 종결됩니다. 2,000만 원까지 ' + wonText(r.remainingToThreshold) + ' 여유가 있습니다.';
    }
    var head = '금융소득 ' + wonText(r.actualFin) + '이 2,000만 원을 ' + wonText(r.overThreshold) + ' 초과해 종합과세 대상입니다. ' +
      r.bracketNote + ' ';
    if (r.diff > 0) head += '15.4% 원천징수로 끝났을 때보다 ' + wonText(r.diff) + '원을 더 내야 합니다(실효세율 ' + pctText(r.effectiveFinRatePct, 1) + ').';
    else if (r.diff < 0) head += '15.4% 원천징수보다 ' + wonText(-r.diff) + '원 환급받습니다(실효세율 ' + pctText(r.effectiveFinRatePct, 1) + ').';
    else head += '추가 납부나 환급 없이 15.4% 원천징수와 같습니다(실효세율 ' + pctText(r.effectiveFinRatePct, 1) + ').';
    return head;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '이자 ' + wonText(r.interest) + ' · 국내 배당 ' + wonText(r.dividendDomestic) +
      ' · 해외 배당 ' + wonText(r.dividendForeign) + ' · 다른 소득 ' +
      (r.mode === 'salary' ? '연봉 ' + wonText(r.salaryGross) : (r.mode === 'direct' ? '과세표준 ' + wonText(r.otherTaxBase) : '없음')) +
      ' · 배당가산 ' + (r.grossUp ? '적용' : '미적용');
    lastSummary =
      '[머니랩 금융소득종합과세 계산]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + r.verdict + ' (금융소득 ' + wonText(r.actualFin) + (r.aggregated ? ', 기준 ' + wonText(r.overThreshold) + ' 초과' : ', 기준 ' + wonText(r.remainingToThreshold) + ' 여유') + ')\n' +
      '· ' + r.bracketNote + '\n' +
      '· 15.4% 원천징수로 종결: ' + wonText(r.withholding) + ' · 종합과세 합산 시 총 세액: ' + wonText(r.totalTaxBurden) + '\n' +
      '· ' + (r.aggregated ? '추가 납부(환급) 예상 세액: ' + signedWon(r.diff) : '추가 납부(환급): 0원') + ' · 금융소득 실효세율 ' + pctText(r.effectiveFinRatePct, 1);

    lastCard = {
      title: '금융소득종합과세',
      subtitle: cond,
      headline: {
        label: r.aggregated ? heroLabel(r) : '2,000만 원 기준',
        value: r.aggregated ? heroValue(r) : wonText(r.remainingToThreshold) + ' 여유',
        sub: r.verdict + ' · 15.4% 원천징수 ' + wonText(r.withholding)
      },
      rows: [
        { label: '금융소득 합계 (이자+배당)', value: wonText(r.actualFin) },
        { label: '판정', value: r.verdict },
        { label: '15.4% 원천징수 세금', value: wonText(r.withholding) },
        { label: '종합과세 합산 시 총 세액', value: wonText(r.totalTaxBurden) },
        { label: r.diff >= 0 ? '추가 납부 예상' : '환급 예상', value: signedWon(r.diff) },
        { label: '금융소득 실효세율', value: pctText(r.effectiveFinRatePct, 1) },
        { label: '적용 과세 방식', value: r.methodLabel }
      ],
      notes: [
        '2026년 귀속 기준 금융소득 2,000만 원 초과 시 제62조 비교과세와 배당가산(Gross-up, 국내 법인 배당 2,000만 원 초과분 10%)을 반영했습니다.',
        '기납부세액은 금융소득 15.4% 원천징수를 가정했습니다. 실제 세액은 해외 원천징수·다른 소득공제·세액공제에 따라 달라집니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    syncMode();
    var input = readInput();
    var r = Calc.finIncomeTaxCalc(input);
    last = r;

    if (!r.valid) {
      setBadge(r);
      UI.text('out-ft-hero-label', heroLabel(r));
      UI.text('out-ft-hero', '—');
      UI.text('out-ft-hero-sub', heroSub(r));
      ['out-ft-finincome', 'out-ft-threshold', 'out-ft-separate', 'out-ft-total', 'out-ft-finburden',
        'out-ft-effective', 'out-ft-bracket', 'out-ft-method'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('ft-bracket-note', '');
      UI.text('ft-summary', summaryText(r));
      UI.html('ft-bracket-body', '');
      UI.html('ft-compare-body', '');
      UI.html('ft-detail-body', '');
      if ($('ft-alert')) $('ft-alert').hidden = true;
      listWarnings('ft-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    setBadge(r);
    UI.text('out-ft-hero-label', heroLabel(r));
    UI.text('out-ft-hero', heroValue(r));
    UI.text('out-ft-hero-sub', heroSub(r));
    UI.text('out-ft-finincome', wonText(r.actualFin));
    UI.text('out-ft-threshold', thresholdText(r));
    UI.text('out-ft-separate', wonText(r.withholding));
    UI.text('out-ft-total', wonText(r.totalTaxBurden));
    UI.text('out-ft-finburden', wonText(r.financeTaxBurden));
    UI.text('out-ft-effective', pctText(r.effectiveFinRatePct, 1));
    UI.text('out-ft-bracket', r.bracketAfter.label);
    UI.text('out-ft-method', r.methodLabel);
    UI.text('ft-bracket-note', r.bracketNote);
    UI.html('ft-bracket-body', bracketRows(r));
    UI.html('ft-compare-body', compareRows(r));
    UI.html('ft-detail-body', detailRows(r));
    UI.text('ft-summary', summaryText(r));

    var alert = $('ft-alert');
    if (alert) {
      if (r.aggregated) {
        alert.hidden = false;
        alert.innerHTML = '<strong>건보료 피부양자 탈락 경고</strong> — 금융소득이 2,000만 원을 넘으면 직장가입자의 피부양자 자격이 상실되고 지역가입자 건강보험료가 별도로 부과됩니다. ' +
          '<a href="health-ins-dep.html">건보료 피부양자 탈락 계산기에서 예상 보험료 확인 →</a>';
      } else {
        alert.hidden = true;
        alert.innerHTML = '';
      }
    }
    listWarnings('ft-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('ft-form')) return;

    ['ft-interest', 'ft-div-domestic', 'ft-div-foreign', 'ft-salary', 'ft-otherbase'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var form = $('ft-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'fin-income-tax.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-fin-income-tax-' + SHARE.stamp() + '.png'; },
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
