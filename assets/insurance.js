/* =========================================================
   건강보험료 피부양자 · 임의계속가입 계산기 페이지 로직 (insurance.html)
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function setValue(id, v) { var el = $(id); if (el) el.value = v; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var RELATIONS = ['spouse', 'ascendant', 'descendant', 'sibling'];
  var RELATION_LABELS = {
    spouse: '배우자', ascendant: '직계존속(부모·조부모)', descendant: '직계비속(자녀)', sibling: '형제자매'
  };

  /* ---------- 입력 읽기 ---------- */
  function readTab() { return checked('tab-premium') ? 'premium' : 'dependent'; }
  function readRelation() {
    var r = selected('dep-relation');
    return RELATIONS.indexOf(r) >= 0 ? r : 'spouse';
  }

  function readDepInput() {
    return {
      relation: readRelation(),
      age: val('dep-age'),
      unmarried: checked('dep-unmarried'),
      disabled: checked('dep-disabled'),
      interestDiv: val('dep-intdiv'),
      business: val('dep-business'),
      bizRegistered: checked('dep-bizreg'),
      rentalIncome: checked('dep-rental'),
      wage: val('dep-wage'),
      pension: val('dep-pension'),
      other: val('dep-other'),
      propertyTaxBase: val('dep-property')
    };
  }

  function readPremInput() {
    return {
      avgMonthlyWage: val('prem-avg'),
      bizIncome: val('prem-biz'),
      finIncome: val('prem-fin'),
      workPensionIncome: val('prem-wp'),
      propertyTaxBase: val('prem-property'),
      jeonseDeposit: val('prem-deposit'),
      monthlyRent: val('prem-rent'),
      mortgageDeduction: val('prem-mdebt'),
      eligible: checked('prem-eligible')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      tab: readTab(),
      rel: readRelation(),
      age: val('dep-age'),
      unmarried: checked('dep-unmarried') ? '1' : '0',
      disabled: checked('dep-disabled') ? '1' : '0',
      intdiv: val('dep-intdiv'),
      biz: val('dep-business'),
      bizreg: checked('dep-bizreg') ? '1' : '0',
      rental: checked('dep-rental') ? '1' : '0',
      wage: val('dep-wage'),
      pension: val('dep-pension'),
      other: val('dep-other'),
      prop: val('dep-property'),
      avg: val('prem-avg'),
      ibiz: val('prem-biz'),
      ifin: val('prem-fin'),
      iwp: val('prem-wp'),
      iprop: val('prem-property'),
      dep: val('prem-deposit'),
      rent: val('prem-rent'),
      mdebt: val('prem-mdebt'),
      elig: checked('prem-eligible') ? '1' : '0'
    };
  }

  function checkRadio(id) { var el = $(id); if (el) el.checked = true; }

  function applyParams(q) {
    var applied = false;
    if (q.tab === 'dependent' || q.tab === 'premium') {
      checkRadio(q.tab === 'premium' ? 'tab-premium' : 'tab-dependent');
      applied = true;
    }
    if (q.rel && RELATIONS.indexOf(q.rel) >= 0 && $('dep-relation')) { $('dep-relation').value = q.rel; applied = true; }
    if (q.age != null && q.age !== '' && $('dep-age')) { $('dep-age').value = String(UI.parse(q.age)); applied = true; }
    var booleans = [
      ['unmarried', 'dep-unmarried'], ['disabled', 'dep-disabled'], ['bizreg', 'dep-bizreg'],
      ['rental', 'dep-rental'], ['elig', 'prem-eligible']
    ];
    for (var i = 0; i < booleans.length; i++) {
      var key = booleans[i][0], id = booleans[i][1];
      if (q[key] === '1' || q[key] === '0') {
        var el = $(id);
        if (el) { el.checked = q[key] === '1'; applied = true; }
      }
    }
    var money = [
      ['intdiv', 'dep-intdiv'], ['biz', 'dep-business'], ['wage', 'dep-wage'], ['pension', 'dep-pension'],
      ['other', 'dep-other'], ['prop', 'dep-property'], ['avg', 'prem-avg'], ['ibiz', 'prem-biz'],
      ['ifin', 'prem-fin'], ['iwp', 'prem-wp'], ['iprop', 'prem-property'], ['dep', 'prem-deposit'],
      ['rent', 'prem-rent'], ['mdebt', 'prem-mdebt']
    ];
    for (var j = 0; j < money.length; j++) {
      var k = money[j][0], mid = money[j][1];
      if (q[k] == null || q[k] === '') continue;
      var field = $(mid);
      if (!field) continue;
      field.value = UI.won(UI.parse(q[k]));
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    return { avgSalary: val('prem-avg'), annualSalary: Math.round(val('prem-avg') * 12) };
  }

  /* ---------- 요약·카드 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }

  function buildShareDep(r) {
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '관계 ' + (RELATION_LABELS[r.relation] || r.relation) +
      ' · 합산소득 ' + wonText(r.totalIncome) + ' · 재산세 과표 ' + wonText(r.propertyTaxBase) +
      (r.disabled ? ' · 장애인·유공자' : '');
    lastSummary =
      '[세후지갑 피부양자 자격 판정]\n' +
      '조건: ' + cond + '\n' +
      '· 판정: ' + (r.eligible ? '피부양자 등재 가능 (요건 충족)' : '피부양자 자격 상실 (요건 미충족)') + '\n' +
      r.checks.map(function (c) { return '· ' + c.label + ': ' + (c.pass ? '통과' : '미충족') + ' (' + c.actual + ')'; }).join('\n') +
      (r.reasons.length ? '\n· 사유: ' + r.reasons.join(' ') : '');
    lastCard = {
      title: '피부양자 자격 판정',
      subtitle: cond,
      headline: {
        label: '판정 결과',
        value: r.eligible ? '등재 가능' : '자격 상실',
        sub: r.eligible ? '소득·재산 요건 충족' : '지역가입자로 전환됩니다'
      },
      rows: [
        { label: '합산소득 (한도 2,000만)', value: wonText(r.totalIncome) },
        { label: '재산세 과세표준', value: wonText(r.propertyTaxBase) },
        { label: '사업소득', value: wonText(r.business) },
        { label: '판정', value: r.eligible ? '자격 유지' : '자격 상실' }
      ],
      notes: [
        '2026년 국민건강보험법 시행규칙 별표 1의2 기준 추정치입니다.',
        '기혼자는 부부 모두 요건을 충족해야 하고, 최종 판정은 공단 확인이 필요합니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function buildSharePrem(r) {
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var v = r.voluntary, rg = r.regional;
    var verdict = r.comparable
      ? (r.cheaper === 'voluntary' ? '임의계속가입 유리 (월 ' + wonText(r.monthlyGap) + ' 절약)' : (r.cheaper === 'regional' ? '지역가입자 유리 (월 ' + wonText(r.monthlyGap) + ' 절약)' : '두 제도 비슷'))
      : '임의계속가입 자격 없음 · 지역가입자 기준';
    var cond = '평균 보수월액 ' + wonText(v.avgMonthlyWage) + ' · 재산세 과표 ' + wonText(val('prem-property')) +
      ' · 퇴직 후 소득 ' + wonText(rg.evaluated);
    lastSummary =
      '[세후지갑 건강보험료 임의계속가입 비교]\n' +
      '조건: ' + cond + '\n' +
      '· 임의계속가입 월 보험료(건강+장기요양): ' + wonText(v.total) + '\n' +
      '· 지역가입자 월 보험료(건강+장기요양): ' + wonText(rg.total) + '\n' +
      '· 결과: ' + verdict + '\n' +
      (r.comparable ? '· 36개월 누적 차이: ' + wonText(r.total36) : '');
    lastCard = {
      title: '건강보험료 비교',
      subtitle: cond,
      headline: { label: '월 보험료 차이', value: wonText(r.monthlyGap), sub: verdict },
      rows: [
        { label: '임의계속가입 월 합계', value: wonText(v.total) },
        { label: '지역가입자 월 합계', value: wonText(rg.total) },
        { label: '월 차이', value: wonText(r.monthlyGap) },
        { label: '36개월 누적 차이', value: wonText(r.total36) }
      ],
      notes: [
        '2026년 보험료율 7.19%, 장기요양 0.9448%, 재산 점수당 211.5원 기준 추정치입니다.',
        '실제 고지액은 공단의 소득·재산 반영 시기와 경감에 따라 달라질 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function syncShare() {
    var tab = readTab();
    if (tab === 'premium') buildSharePrem(last && last.tab === 'premium' ? last.data : null);
    else buildShareDep(last && last.tab === 'dependent' ? last.data : null);
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 표시 도우미 ---------- */
  function row(label, value, opts) {
    opts = opts || {};
    var style = opts.bold ? ' style="font-weight:750"' : '';
    var cls = opts.accent ? ' style="font-weight:750;color:var(--accent-dark)"' : style;
    return '<tr><td>' + UI.escape(label) + '</td><td' + cls + '>' + UI.escape(value) + '</td></tr>';
  }

  function listWarnings(id, warnings) {
    if (warnings && warnings.length) {
      UI.html(id, warnings.map(function (w) { return '· ' + UI.escape(w); }).join('<br>'));
      UI.show(id, true);
    } else {
      UI.html(id, '');
      UI.show(id, false);
    }
  }

  /* ---------- 피부양자 판정 렌더 ---------- */
  function renderDep() {
    var input = readDepInput();
    UI.show('dep-sibling-fields', input.relation === 'sibling');
    var r = Calc.dependentCheck(input);
    last = { tab: 'dependent', data: r };

    UI.text('out-dep-badge', r.eligible ? '요건 충족' : '미충족 ' + r.reasons.length + '건');
    UI.text('out-dep-verdict', r.eligible ? '등재 가능' : '자격 상실');
    UI.text('out-dep-sub', r.eligible
      ? '직장가입자의 피부양자로 등재할 수 있습니다.'
      : '지역가입자로 전환되어 보험료가 부과됩니다.');
    UI.text('out-dep-income', wonText(r.totalIncome));
    UI.text('out-dep-property', wonText(r.propertyTaxBase));
    UI.text('out-dep-business', wonText(r.business));

    var rows = r.checks.map(function (c) {
      var mark = c.pass ? '통과' : '미충족';
      var color = c.pass ? '' : ' style="font-weight:750;color:var(--warn, #b45309)"';
      return '<tr><td>' + UI.escape(c.label) + '<br><span style="color:var(--muted);font-size:.85em">' +
        UI.escape(c.standard) + '</span></td><td>' + UI.escape(c.actual) + '</td><td' + color + '>' + mark + '</td></tr>';
    });
    UI.html('dep-body', rows.join(''));

    var msg = '합산소득 ' + UI.shortWon(r.totalIncome) + '(연 2,000만 원 이하), 재산세 과세표준 ' +
      UI.shortWon(r.propertyTaxBase) + ', 사업소득 ' + UI.shortWon(r.business) + ' 기준으로 ';
    msg += r.eligible ? '피부양자 자격 요건을 모두 충족합니다.' : '피부양자 자격 요건을 충족하지 못합니다.';
    UI.text('dep-summary', msg);

    var warnings = r.reasons.slice();
    warnings.push('기혼자인 피부양자는 부부 모두 소득·재산 요건을 충족해야 합니다.');
    warnings.push('소득·재산은 매년 11월 정기심사 등으로 재확인되며, 최종 자격은 국민건강보험공단 확인이 필요합니다.');
    listWarnings('dep-warning', warnings);
    syncShare();
  }

  /* ---------- 지역가입자 vs 임의계속가입 렌더 ---------- */
  function renderPremium() {
    var input = readPremInput();
    var r = Calc.insuranceCompare(input);
    last = { tab: 'premium', data: r };

    if (!r.valid) {
      UI.text('out-prem-badge', '—');
      UI.text('out-prem-hero-label', '월 보험료 차이');
      UI.html('out-prem-hero', '—');
      UI.text('out-prem-sub', '평균 보수월액이나 소득·재산을 입력하면 비교합니다.');
      UI.text('out-prem-vol', '0원');
      UI.text('out-prem-reg', '0원');
      UI.text('out-prem-gap', '0원');
      UI.text('out-prem-36', '0원');
      UI.html('prem-body', '<tr><td colspan="2">금액을 입력하면 보험료 비교가 표시됩니다.</td></tr>');
      UI.text('prem-summary', '');
      listWarnings('prem-warning', []);
      syncShare();
      return;
    }

    var v = r.voluntary, rg = r.regional;
    if (r.comparable) {
      if (r.cheaper === 'voluntary') {
        UI.text('out-prem-badge', '임의계속가입 유리');
        UI.text('out-prem-hero-label', '임의계속가입이 월 더 저렴');
        UI.text('out-prem-sub', '36개월 누적 약 ' + wonText(r.total36) + ' 차이 (지역보험료가 그대로일 때)');
      } else if (r.cheaper === 'regional') {
        UI.text('out-prem-badge', '지역가입자 유리');
        UI.text('out-prem-hero-label', '지역가입자가 월 더 저렴');
        UI.text('out-prem-sub', '임의계속가입을 신청하지 않는 편이 낫습니다. 36개월 누적 약 ' + wonText(r.total36) + ' 차이');
      } else {
        UI.text('out-prem-badge', '보험료 비슷');
        UI.text('out-prem-hero-label', '월 보험료 차이');
        UI.text('out-prem-sub', '두 제도의 월 보험료가 같습니다.');
      }
      UI.html('out-prem-hero', UI.won(r.monthlyGap) + '<span style="font-size:.55em;font-weight:700">원</span>');
    } else {
      UI.text('out-prem-badge', v.valid ? '임의계속가입 자격 없음' : '지역가입자 기준');
      UI.text('out-prem-hero-label', '지역가입자 월 보험료 (건강+장기요양)');
      UI.html('out-prem-hero', UI.won(rg.total) + '<span style="font-size:.55em;font-weight:700">원</span>');
      UI.text('out-prem-sub', v.valid
        ? '퇴직 전 18개월 중 직장가입 기간이 1년 미만이면 임의계속가입을 신청할 수 없습니다.'
        : '평균 보수월액을 입력하면 임의계속가입 보험료와 비교합니다.');
    }
    UI.text('out-prem-vol', v.valid ? wonText(v.total) : '—');
    UI.text('out-prem-reg', wonText(rg.total));
    UI.text('out-prem-gap', r.comparable ? wonText(r.monthlyGap) : '—');
    UI.text('out-prem-36', r.comparable ? wonText(r.total36) : '—');

    var rows = [];
    rows.push(row('— 임의계속가입 —', ''));
    rows.push(row('평균 보수월액 (최근 12개월)', wonText(v.avgMonthlyWage)));
    rows.push(row('건강보험료 (7.19% × 50%)', wonText(v.baseHealth)));
    if (v.excess > 0) {
      rows.push(row('보수 외 소득 ' + wonText(v.excess) + ' 초과분 추가', wonText(v.extraHealth)));
    }
    rows.push(row('장기요양보험료 (건강보험료의 13.14%)', wonText(v.ltc)));
    rows.push(row('임의계속가입 월 합계', wonText(v.total), { bold: true }));

    rows.push(row('— 지역가입자 —', ''));
    rows.push(row('평가소득 (근로·연금 50%, 이자·배당 1,000만 초과 시 전액)', wonText(rg.evaluated)));
    rows.push(row('소득월액 (평가소득 ÷ 12)', wonText(rg.incomeMonthly)));
    rows.push(row('소득분 보험료 (7.19%' + (rg.incomeFloorApplied ? ', 하한 20,160원 적용' : '') + ')', wonText(rg.incomePremium)));
    if (rg.rentalEval > 0) rows.push(row('전월세 평가액 ((보증금 + 월세×40) × 30%)', wonText(rg.rentalEval)));
    rows.push(row('재산 공제 후 금액 (1억·대출 공제)', wonText(rg.propertyBase)));
    rows.push(row('재산 등급 · 점수', (rg.grade > 0 ? rg.grade + '등급 · ' + rg.points + '점' : '해당 없음')));
    rows.push(row('재산분 보험료 (점수 × 211.5원)', wonText(rg.propertyPremium)));
    rows.push(row('건강보험료 (상한 4,591,740원)', wonText(rg.health)));
    rows.push(row('장기요양보험료 (건강보험료의 13.14%)', wonText(rg.ltc)));
    rows.push(row('지역가입자 월 합계', wonText(rg.total), { bold: true }));
    if (r.comparable) {
      rows.push(row('월 차이 (임의계속 − 지역)', wonText(r.diff)));
      rows.push(row('36개월 누적 차이', wonText(r.total36), { accent: true }));
    }
    UI.html('prem-body', rows.join(''));

    var msg = '평균 보수월액 ' + UI.shortWon(v.avgMonthlyWage) + ' 기준 임의계속가입 월 보험료는 ' +
      (v.valid ? UI.shortWon(v.total) : '—') + ', 지역가입자 월 보험료는 ' + UI.shortWon(rg.total) + '입니다. ';
    if (r.comparable) {
      msg += r.cheaper === 'voluntary'
        ? '임의계속가입이 월 ' + UI.shortWon(r.monthlyGap) + ' 저렴합니다.'
        : (r.cheaper === 'regional' ? '지역가입자가 월 ' + UI.shortWon(r.monthlyGap) + ' 저렴합니다.' : '두 제도 보험료가 같습니다.');
    } else {
      msg += '임의계속가입 자격 요건을 충족하지 않아 지역가입자 보험료만 계산했습니다.';
    }
    UI.text('prem-summary', msg);

    var warnings = [];
    warnings.push('임의계속가입은 퇴직 전 18개월 중 직장가입 기간이 통산 1년(365일) 이상이어야 하고, 지역가입자가 된 뒤 첫 지역보험료 납부기한부터 2개월 안에 신청해야 합니다. 기간은 퇴직 다음 날부터 최대 36개월입니다.');
    warnings.push('지역가입자 보험료는 소득·재산 반영 시기(1~10월 전전년도, 11~12월 전년도)와 매년 11월 재산 과표 변동으로 달라집니다. 경감(농어촌 22%, 노인·장애인 등)과 한시 감액은 반영하지 않았습니다.');
    warnings.push('자동차는 2024년 2월분부터 지역가입자 보험료 부과 대상에서 폐지되어 반영하지 않습니다. 직장가입자의 피부양자가 될 수 있다면 보험료가 0원이므로 피부양자 자격을 먼저 확인하세요.');
    listWarnings('prem-warning', warnings);
    syncShare();
  }

  /* ---------- 탭 전환 ---------- */
  function syncTabs() {
    var prem = readTab() === 'premium';
    UI.show('dep-grid', !prem);
    UI.show('prem-grid', prem);
    UI.show('dep-detail-card', !prem);
    UI.show('prem-detail-card', prem);
    UI.show('dep-guide-card', !prem);
    UI.show('prem-guide-card', prem);
  }

  function render() {
    syncTabs();
    if (readTab() === 'premium') renderPremium();
    else renderDep();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    ['dep-intdiv', 'dep-business', 'dep-wage', 'dep-pension', 'dep-other', 'dep-property',
      'prem-avg', 'prem-biz', 'prem-fin', 'prem-wp', 'prem-property', 'prem-deposit', 'prem-rent', 'prem-mdebt'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    UI.bindNumberInput($('dep-age'), render);

    ['dep-form', 'prem-form'].forEach(function (id) {
      var form = $(id);
      if (!form) return;
      form.addEventListener('input', render);
      form.addEventListener('change', render);
      UI.bindChips(form, render);
    });

    ['tab-dependent', 'tab-premium', 'dep-relation', 'dep-unmarried', 'dep-disabled', 'dep-bizreg',
      'dep-rental', 'prem-eligible'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'insurance.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-insurance-' + SHARE.stamp() + '.png'; },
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
