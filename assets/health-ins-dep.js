/* =========================================================
   건보료 피부양자 탈락 · 지역가입자 전환 건강보험료 (health-ins-dep.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.healthInsDepCalc 하나로만 합니다.
   소득·재산으로 피부양자 유지 여부를 판정하고, 탈락 시 지역가입자로
   전환됐을 때의 예상 월 건강보험료·장기요양보험료와 연간 부담액을 계산합니다.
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
  function readInput() {
    return {
      interestDiv: val('hd-intdiv'),
      business: val('hd-business'),
      bizRegistered: isChecked('hd-bizreg'),
      rentalIncome: isChecked('hd-rental'),
      wage: val('hd-wage'),
      pension: val('hd-pension'),
      propertyTaxBase: val('hd-property'),
      mortgageDeduction: val('hd-mortgage')
    };
  }

  /* ---------- 공유 링크 ---------- */
  var MONEY = [
    ['intdiv', 'hd-intdiv'], ['biz', 'hd-business'], ['wage', 'hd-wage'],
    ['pension', 'hd-pension'], ['prop', 'hd-property'], ['mortgage', 'hd-mortgage']
  ];

  function contextParams() {
    return {
      intdiv: val('hd-intdiv'),
      biz: val('hd-business'),
      bizreg: isChecked('hd-bizreg') ? '1' : '0',
      rental: isChecked('hd-rental') ? '1' : '0',
      wage: val('hd-wage'),
      pension: val('hd-pension'),
      prop: val('hd-property'),
      mortgage: val('hd-mortgage')
    };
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
    if (q.bizreg === '1' || q.bizreg === '0') { $('hd-bizreg').checked = q.bizreg === '1'; applied = true; }
    if (q.rental === '1' || q.rental === '0') { $('hd-rental').checked = q.rental === '1'; applied = true; }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.intdiv = String(last.interestDiv);
      out.wage = String(last.wage);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 1 : d); }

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
    var el = $('out-hd-badge');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r && r.valid) el.classList.add(r.eligible ? 'badge--safe' : 'badge--over');
    }
    el.textContent = (r && r.valid) ? r.badge : '—';
  }

  function checkRows(r) {
    return r.checks.map(function (c) {
      var mark = c.pass ? '통과' : '미충족';
      var color = c.pass ? '' : ' style="font-weight:750;color:var(--warn, #b45309)"';
      return '<tr><td>' + UI.escape(c.label) + '<br><span style="color:var(--muted);font-size:.85em">' +
        UI.escape(c.standard) + '</span></td><td>' + UI.escape(c.actual) + '</td><td' + color + '>' +
        UI.escape(mark) + '</td></tr>';
    }).join('');
  }

  function premiumRows(r) {
    var rg = r.regional;
    var rows = [];
    rows.push(['소득분 — 평가소득', wonText(rg.evaluated), '사업 100% · 이자·배당 1,000만 원 초과 시 전액 · 근로·공적연금 50%']);
    rows.push(['소득월액 (평가소득 ÷ 12)', wonText(rg.incomeMonthly), '2026년 건강보험료율 7.19%']);
    rows.push(['소득분 건강보험료', wonText(rg.incomePremium), rg.incomeFloorApplied ? '연 336만 원 이하 → 월 하한 20,160원' : 'floor(소득월액 × 7.19%, 10원)']);
    rows.push(['재산 공제 후 금액', wonText(rg.propertyBase), '재산세 과표 − 기본공제 1억 원 − 부채 공제 ' + UI.won(r.mortgageDeduction) + '원']);
    rows.push(['재산 등급 · 점수', rg.grade > 0 ? rg.grade + '등급 · ' + rg.points + '점' : '해당 없음(0원)', '공제 후 금액을 60등급 재산점수표에 적용']);
    rows.push(['재산분 건강보험료', wonText(rg.propertyPremium), '점수 × 211.5원']);
    rows.push(['건강보험료 합계', wonText(r.health), rg.capped ? '상한 4,591,740원 적용' : '소득분 + 재산분']);
    rows.push(['장기요양보험료', wonText(r.ltc), '건강보험료 × 0.9448% ÷ 7.19% (13.14%)']);
    rows.push(['월 합계 (건강 + 장기요양)', wonText(r.monthlyTotal), r.eligible ? '현재 피부양자 유지 가능' : '지역가입자 전환 시 예상']);
    rows.push(['연간 부담액 (× 12)', wonText(r.annualTotal), r.eligible ? '전환 시 기준' : '월 합계 × 12개월']);
    return rows.map(function (row, idx) {
      var bold = idx >= rows.length - 2 ? ' style="font-weight:750"' : '';
      return '<tr><td>' + UI.escape(row[0]) + '</td><td' + bold + '>' + UI.escape(row[1]) +
        '</td><td>' + UI.escape(row[2]) + '</td></tr>';
    }).join('');
  }

  function tipsHtml(r) {
    return r.tips.map(function (t) { return '<li>' + UI.escape(t) + '</li>'; }).join('');
  }

  function summaryText(r) {
    if (!r || !r.valid) return '소득·재산을 입력하면 피부양자 유지 여부와 지역가입자 전환 시 예상 월 보험료를 계산합니다.';
    if (r.eligible) {
      return '합산소득 ' + wonText(r.totalIncome) + ', 재산세 과세표준 ' + wonText(r.propertyTaxBase) +
        '으로 피부양자 요건을 모두 충족합니다. 지금은 보험료 부담이 없고, 지역가입자로 전환되면 월 ' + wonText(r.monthlyTotal) +
        '(연 ' + wonText(r.annualTotal) + ')이 부과됩니다.';
    }
    return r.reasonLine + ' 지역가입자로 전환되면 예상 월 보험료는 ' + wonText(r.monthlyTotal) +
      ' (건강보험료 ' + wonText(r.monthlyHealth) + ' + 장기요양보험료 ' + wonText(r.monthlyLtc) +
      '), 연간 추가 부담은 ' + wonText(r.additionalAnnual) + '입니다.';
  }

  function heroSub(r) {
    if (!r || !r.valid) return '소득·재산을 입력하면 계산합니다.';
    if (r.eligible) {
      return '현재 피부양자 요건 충족(추가 부담 0원) · 전환되면 연 ' + wonText(r.annualTotal);
    }
    return '건강보험료 ' + wonText(r.monthlyHealth) + ' + 장기요양보험료 ' + wonText(r.monthlyLtc) +
      ' · 연간 ' + wonText(r.annualTotal);
  }

  function overText(r) {
    if (r.totalIncome > r.incomeThreshold) return wonText(r.overIncome) + ' 초과';
    return wonText(r.incomeMargin) + ' 여유';
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '합산소득 ' + wonText(r.totalIncome) + ' (이자·배당 ' + wonText(r.interestDiv) + ' · 사업 ' + wonText(r.business) +
      ' · 근로 ' + wonText(r.wage) + ' · 연금 ' + wonText(r.pension) + ') · 재산세 과표 ' + wonText(r.propertyTaxBase) +
      ' · 부채 공제 ' + wonText(r.mortgageDeduction);
    lastSummary =
      '[세후지갑 건보료 피부양자 탈락·지역가입자 전환 계산]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + r.badge + '\n' +
      '· 사유: ' + r.reasonLine + '\n' +
      '· 지역가입자 전환 시 예상 월 보험료(건강+장기요양): ' + wonText(r.monthlyTotal) +
      ' (건강 ' + wonText(r.monthlyHealth) + ' + 장기요양 ' + wonText(r.monthlyLtc) + ')\n' +
      '· 연간 부담액: ' + wonText(r.annualTotal) + ' · 지금 탈락 시 연간 추가 부담: ' + wonText(r.additionalAnnual);

    lastCard = {
      title: '건보료 피부양자 탈락 체크',
      subtitle: cond,
      headline: {
        label: '지역가입자 전환 시 예상 월 보험료',
        value: wonText(r.monthlyTotal),
        sub: r.badge + ' · 연 ' + wonText(r.annualTotal)
      },
      rows: [
        { label: '판정', value: r.badge },
        { label: '합산소득 (한도 2,000만 원)', value: wonText(r.totalIncome) },
        { label: '재산세 과세표준', value: wonText(r.propertyTaxBase) },
        { label: '월 건강보험료', value: wonText(r.monthlyHealth) },
        { label: '월 장기요양보험료', value: wonText(r.monthlyLtc) },
        { label: '월 합계 (건강+장기요양)', value: wonText(r.monthlyTotal) },
        { label: '연간 부담액', value: wonText(r.annualTotal) }
      ],
      notes: [
        '2026년 기준 건강보험료율 7.19%, 장기요양보험료율 0.9448%(건강보험료의 13.14%), 재산점수당 211.5원입니다.',
        '재산 기본공제 1억 원(2024.2 개정)과 주택금융부채 공제(최대 5,000만 원)를 반영한 참고용 추정치입니다. 최종 자격·고지액은 국민건강보험공단 확인이 필요합니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    var input = readInput();
    var r = Calc.healthInsDepCalc(input);
    last = r;

    if (!r.valid) {
      setBadge(r);
      UI.text('out-hd-hero-label', '지역가입자 전환 시 예상 월 보험료');
      UI.text('out-hd-hero', '—');
      UI.text('out-hd-hero-sub', heroSub(r));
      ['out-hd-health', 'out-hd-ltc', 'out-hd-annual', 'out-hd-income', 'out-hd-property', 'out-hd-over', 'out-hd-grade',
        'out-hd-reason'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('hd-summary', '');
      UI.html('hd-check-body', '');
      UI.html('hd-premium-body', '');
      UI.html('hd-tips', '');
      listWarnings('hd-warning', []);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    setBadge(r);
    UI.text('out-hd-hero-label', r.eligible ? '지역가입자로 전환된다면 월 보험료' : '지역가입자 전환 시 예상 월 보험료');
    UI.text('out-hd-hero', wonText(r.monthlyTotal));
    UI.text('out-hd-hero-sub', heroSub(r));
    UI.text('out-hd-health', wonText(r.monthlyHealth));
    UI.text('out-hd-ltc', wonText(r.monthlyLtc));
    UI.text('out-hd-annual', wonText(r.annualTotal));
    UI.text('out-hd-income', wonText(r.totalIncome));
    UI.text('out-hd-property', wonText(r.propertyTaxBase));
    UI.text('out-hd-over', overText(r));
    UI.text('out-hd-grade', r.regional.grade > 0 ? r.regional.grade + '등급 · ' + r.regional.points + '점' : '해당 없음');
    UI.text('out-hd-reason', r.reasonLine);
    UI.html('hd-check-body', checkRows(r));
    UI.html('hd-premium-body', premiumRows(r));
    UI.html('hd-tips', tipsHtml(r));
    UI.text('hd-summary', summaryText(r));

    var warnings = r.warnings.slice();
    warnings.push('2026년 요율(건강보험 7.19%·장기요양 13.14%·점수당 211.5원) 기준 추정치입니다. 실제 고지액은 공단의 소득·재산 반영 시기와 경감(농어촌 22%, 노인·장애인 등)에 따라 달라질 수 있습니다.');
    warnings.push('기혼 피부양자는 부부 모두 소득·재산 요건을 충족해야 하며, 최종 자격은 국민건강보험공단 확인이 필요합니다.');
    listWarnings('hd-warning', warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('hd-form')) return;

    ['hd-intdiv', 'hd-business', 'hd-wage', 'hd-pension', 'hd-property', 'hd-mortgage'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var form = $('hd-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'health-ins-dep.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-health-ins-dep-' + SHARE.stamp() + '.png'; },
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
