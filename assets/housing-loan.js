/* =========================================================
   정책대출 비교 — 디딤돌 · 신생아 특례 · 보금자리론 · 버팀목 (housing-loan.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.housingLoanCalc 하나로만 합니다.
   입력값 → 자격·예상 한도·우대금리 반영 금리·월 상환액·총 이자 비교, 결과 카드·공유.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;
  var purchaseProduct = 'didimdol';
  var rentProduct = 'buttimok';

  var PRODUCT_KEYS_PURCHASE = ['didimdol', 'newbornDidimdol', 'bogeumjari'];
  var PRODUCT_KEYS_RENT = ['buttimok', 'newbornButtimok'];

  function productRadioId(key) {
    return 'hl-prod-' + key;
  }

  function currentMode() {
    return isChecked('hl-mode-rent') ? 'rent' : 'purchase';
  }

  function currentProduct(mode) {
    var keys = mode === 'rent' ? PRODUCT_KEYS_RENT : PRODUCT_KEYS_PURCHASE;
    for (var i = 0; i < keys.length; i++) {
      var el = $(productRadioId(keys[i]));
      if (el && el.checked) return keys[i];
    }
    return keys[0];
  }

  /* ---------- 입력 읽기 ---------- */
  function readInput() {
    var mode = currentMode();
    return {
      mode: mode,
      product: currentProduct(mode),
      income: val('hl-income'),
      netWorth: val('hl-networth'),
      price: val('hl-price'),
      loanAmount: val('hl-loan'),
      region: selected('hl-region'),
      years: val('hl-years'),
      method: (function () {
        if (isChecked('hl-method-equalPrincipal')) return 'equalPrincipal';
        if (isChecked('hl-method-graduated')) return 'graduated';
        return 'equalPayment';
      })(),
      children: val('hl-children'),
      savingsYears: val('hl-savings'),
      intakeYear: isChecked('hl-intake-2026') ? 2026 : 2027,
      newlywed: isChecked('hl-newlywed'),
      newborn: isChecked('hl-newborn'),
      firstTime: isChecked('hl-first'),
      dualIncome: isChecked('hl-dual'),
      eContract: isChecked('hl-econtract')
    };
  }

  function contextParams() {
    var mode = currentMode();
    var prod = last && last.selected ? last.selected.key : currentProduct(mode);
    return {
      mode: mode,
      product: prod,
      income: String(val('hl-income')),
      networth: String(val('hl-networth')),
      price: String(val('hl-price')),
      loan: String(val('hl-loan')),
      region: selected('hl-region'),
      years: String(val('hl-years')),
      method: (function () {
        if (isChecked('hl-method-equalPrincipal')) return 'equalPrincipal';
        if (isChecked('hl-method-graduated')) return 'graduated';
        return 'equalPayment';
      })(),
      children: String(val('hl-children')),
      savings: String(val('hl-savings')),
      intake: isChecked('hl-intake-2026') ? '2026' : '2027',
      newlywed: isChecked('hl-newlywed') ? '1' : '0',
      newborn: isChecked('hl-newborn') ? '1' : '0',
      first: isChecked('hl-first') ? '1' : '0',
      dual: isChecked('hl-dual') ? '1' : '0',
      econtract: isChecked('hl-econtract') ? '1' : '0'
    };
  }

  function setRadio(name, id) {
    var el = $(id);
    if (el) el.checked = true;
  }

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  var MODE_IDS = ['hl-mode-purchase', 'hl-mode-rent'];
  var METHOD_IDS = ['hl-method-equalPayment', 'hl-method-equalPrincipal', 'hl-method-graduated'];
  var INTAKE_IDS = ['hl-intake-2027', 'hl-intake-2026'];
  var PROD_IDS = ['hl-prod-didimdol', 'hl-prod-newbornDidimdol', 'hl-prod-bogeumjari', 'hl-prod-buttimok', 'hl-prod-newbornButtimok'];

  function applyParams(q) {
    var applied = false;
    if (q.mode === 'purchase' || q.mode === 'rent') {
      checkOnly(MODE_IDS, q.mode === 'rent' ? 'hl-mode-rent' : 'hl-mode-purchase');
      applied = true;
    }
    if (q.product != null && q.product !== '') {
      var key = String(q.product);
      if (PRODUCT_KEYS_PURCHASE.indexOf(key) >= 0 || PRODUCT_KEYS_RENT.indexOf(key) >= 0) {
        checkOnly(PROD_IDS, productRadioId(key));
        if (PRODUCT_KEYS_RENT.indexOf(key) >= 0) {
          rentProduct = key;
          checkOnly(MODE_IDS, 'hl-mode-rent');
        } else {
          purchaseProduct = key;
          checkOnly(MODE_IDS, 'hl-mode-purchase');
        }
        applied = true;
      }
    }
    if (q.income != null && q.income !== '') { var v = UI.parse(q.income); if (v >= 0) { $('hl-income').value = UI.won(v); applied = true; } }
    if (q.networth != null && q.networth !== '') { var v2 = UI.parse(q.networth); if (v2 >= 0) { $('hl-networth').value = UI.won(v2); applied = true; } }
    if (q.price != null && q.price !== '') { var v3 = UI.parse(q.price); if (v3 > 0) { $('hl-price').value = UI.won(v3); applied = true; } }
    if (q.loan != null && q.loan !== '') { var v4 = UI.parse(q.loan); if (v4 >= 0) { $('hl-loan').value = UI.won(v4); applied = true; } }
    if (q.region === 'metro' || q.region === 'local') { $('hl-region').value = q.region; applied = true; }
    if (q.years != null && q.years !== '' && $('hl-years')) {
      var ys = String(Math.round(UI.parse(q.years)));
      if (['10', '15', '20', '30', '40'].indexOf(ys) >= 0) { $('hl-years').value = ys; applied = true; }
    }
    if (q.method === 'equalPayment' || q.method === 'equalPrincipal' || q.method === 'graduated') {
      checkOnly(METHOD_IDS, 'hl-method-' + q.method);
      applied = true;
    }
    if (q.children != null && q.children !== '' && $('hl-children')) {
      var cs = String(Math.round(UI.parse(q.children)));
      if (['0', '1', '2', '3'].indexOf(cs) >= 0) { $('hl-children').value = cs; applied = true; }
    }
    if (q.savings != null && q.savings !== '' && $('hl-savings')) {
      var ss = String(Math.round(UI.parse(q.savings)));
      if (['0', '5', '10', '15'].indexOf(ss) >= 0) { $('hl-savings').value = ss; applied = true; }
    }
    if (q.intake === '2026' || q.intake === '2027') {
      checkOnly(INTAKE_IDS, q.intake === '2026' ? 'hl-intake-2026' : 'hl-intake-2027');
      applied = true;
    }
    [
      ['newlywed', 'hl-newlywed'], ['newborn', 'hl-newborn'], ['first', 'hl-first'],
      ['dual', 'hl-dual'], ['econtract', 'hl-econtract']
    ].forEach(function (pair) {
      if (q[pair[0]] != null && q[pair[0]] !== '' && $(pair[1])) {
        var s = String(q[pair[0]]);
        $(pair[1]).checked = !(s === '0' || s === 'no' || s === 'false');
        applied = true;
      }
    });
    syncMode();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.income = lastInput.income;
      out.rate = last.selected.ratePct;
      out.years = lastInput.years;
      out.loan = last.selected.loan;
      out.method = lastInput.method;
      out.price = lastInput.price;
    }
    return out;
  }

  var lastInput = null;

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n) { return UI.pct(n, 2); }

  function row(label, value, opts) {
    opts = opts || {};
    var cls = opts.accent ? ' style="font-weight:750;color:var(--accent-dark)"'
      : (opts.bold ? ' style="font-weight:750"' : '');
    return '<tr><td>' + UI.escape(label) + '</td><td' + cls + '>' + UI.escape(value) + '</td></tr>';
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

  function syncMode() {
    var mode = currentMode();
    var gP = $('hl-prod-group-purchase');
    var gR = $('hl-prod-group-rent');
    if (gP) gP.hidden = mode !== 'purchase';
    if (gR) gR.hidden = mode !== 'rent';
    var active = currentProduct(mode);
    if (mode === 'purchase') purchaseProduct = active; else rentProduct = active;
    var priceLabel = $('hl-price-label');
    var priceHint = $('hl-price-hint');
    if (priceLabel) priceLabel.textContent = mode === 'rent' ? '전세보증금' : '주택가격 (담보평가액)';
    if (priceHint) {
      priceHint.textContent = mode === 'rent'
        ? '임차보증금입니다. 버팀목은 보증금의 70~80%와 지역별 한도 중 작은 금액입니다.'
        : '매매가격이 아니라 담보평가액 기준입니다. 전용면적 85㎡ 이하(읍·면 100㎡) 주택입니다.';
    }
  }

  function methodText(sch, method) {
    if (method === 'equalPayment') return '매월 ' + wonText(sch.firstPayment);
    return '첫 달 ' + wonText(sch.firstPayment) + ' → 마지막 달 ' + wonText(sch.lastPayment);
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    var c = lastInput;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var s = r.selected;
    var modeLabel = r.mode === 'rent' ? '전세' : '매매';
    var cond = modeLabel + ' · ' + s.label +
      ' · 연소득 ' + wonText(c.income) + ' · 순자산 ' + wonText(c.netWorth) +
      ' · ' + (r.mode === 'rent' ? '보증금 ' : '주택가격 ') + wonText(c.price) +
      ' · 만기 ' + s.years + '년 · ' + s.schedule.methodLabel +
      (r.region === 'local' ? ' · 지방' : ' · 수도권');

    lastSummary =
      '[세후지갑 정책대출 비교]\n' +
      '조건: ' + cond + '\n' +
      '· 자격: ' + (s.eligible ? '충족' : '미달 — ' + s.fails.join(' / ')) + '\n' +
      '· 예상 한도 ' + wonText(s.limit) + ' · 적용 대출금 ' + wonText(s.loan) + '\n' +
      '· 예상 금리 연 ' + pctText(s.ratePct) + ' (기본 ' + pctText(s.baseRatePct) + ' − 우대 ' + s.preferencePct + '%p)\n' +
      '· 월 상환액 ' + methodText(s.schedule, s.schedule.method) + '\n' +
      '· 총 이자 ' + wonText(s.schedule.totalInterest) + ' · 총 상환액 ' + wonText(s.schedule.totalPayment);

    lastCard = {
      title: '정책대출 한도·금리 계산',
      subtitle: cond + ' · 2027년 접수 기준',
      headline: {
        label: s.shortLabel + ' 예상 월 상환액 (' + s.schedule.methodLabel + ')',
        value: wonText(s.schedule.firstPayment),
        sub: '예상 한도 ' + wonText(s.limit) + ' · 연 ' + pctText(s.ratePct) + ' · 총 이자 ' + wonText(s.schedule.totalInterest)
      },
      rows: [
        { label: '자격', value: s.eligible ? '충족' : '미달' },
        { label: '예상 한도', value: wonText(s.limit) },
        { label: '적용 금리 (연)', value: pctText(s.ratePct) + ' (우대 ' + s.preferencePct + '%p)' },
        { label: '계산 대출금', value: wonText(s.loan) },
        { label: '월 상환액', value: methodText(s.schedule, s.schedule.method) },
        { label: '총 이자', value: wonText(s.schedule.totalInterest) }
      ],
      notes: [
        '2026년 11~12월 공시·고시와 2027년 접수분 순자산 기준(구입 5.39억·전월세 3.74억 원)으로 계산한 참고용 추정치입니다.',
        '실제 한도·금리는 수탁은행 심사(방공제·선순위채권·기존 대출 반영)에 따라 달라질 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 렌더 ---------- */
  function render() {
    var input = readInput();
    var r = Calc.housingLoanCalc(input);
    last = r;
    lastInput = input;

    var s = r.selected;
    var modeLabel = r.mode === 'rent' ? '전세' : '매매';

    UI.text('out-hl-head-label', '선택 상품 · ' + (r.method === 'graduated' ? '첫 달 상환액' : '예상 월 상환액'));
    UI.text('out-hl-prod-name', (r.intakeYear === 2027 ? '2027년 접수 기준' : '2026년 접수 기준') + ' · ' + s.label);

    if (!r.valid) {
      UI.text('out-hl-monthly', '—');
      UI.text('out-hl-badge', '—');
      UI.text('out-hl-sub', '연소득과 ' + (r.mode === 'rent' ? '전세보증금' : '주택가격') + '을 입력하면 상품별 한도·금리·월 상환액을 계산합니다.');
      UI.text('out-hl-limit', '—');
      UI.text('out-hl-rate', '—');
      UI.text('out-hl-pref', '—');
      UI.text('out-hl-loan', '—');
      UI.text('out-hl-interest', '—');
      UI.text('out-hl-total', '—');
      UI.text('hl-note', '2026년 11~12월 공시 기준으로 매매(디딤돌·신생아 특례·보금자리론)와 전세(버팀목·신생아 특례) 상품을 비교합니다.');
      UI.html('hl-compare-body', '');
      UI.html('hl-method-body', '');
      UI.html('hl-breakdown-body', '');
      UI.text('hl-compare-note', '연소득과 집값을 입력하면 상품별 자격·한도·금리·월 상환액을 같은 조건에서 비교합니다.');
      listWarnings('hl-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-hl-monthly', wonText(s.schedule.firstPayment));
    UI.text('out-hl-badge', !s.eligible ? '자격 미달' : (r.bestKey === s.key ? '자격 충족 · 최저 금리' : '자격 충족'));
    UI.text('out-hl-sub',
      s.schedule.methodLabel + ' · ' + methodText(s.schedule, s.schedule.method) +
      ' · 총 이자 ' + wonText(s.schedule.totalInterest) + ' · 총 상환액 ' + wonText(s.schedule.totalPayment) +
      (s.limited ? ' · 희망금액이 한도를 넘어 한도 기준' : ''));
    UI.text('out-hl-limit', wonText(s.limit));
    UI.text('out-hl-rate', pctText(s.ratePct));
    UI.text('out-hl-pref', (s.preferencePct > 0 ? '-' : '') + s.preferencePct + '%p');
    UI.text('out-hl-loan', wonText(s.loan));
    UI.text('out-hl-interest', wonText(s.schedule.totalInterest));
    UI.text('out-hl-total', wonText(s.schedule.totalPayment));

    var noteParts = [];
    if (s.eligible) {
      noteParts.push('이 조건에서 ' + s.label + ' 신청 요건(소득 ' + UI.shortWon(s.incomeLimit, false) + ' 이하' +
        (s.netWorthLimit > 0 ? ', 순자산 ' + UI.shortWon(s.netWorthLimit, false) + ' 이하' : '') +
        ', ' + (r.mode === 'rent' ? '보증금 ' : '주택가격 ') + UI.shortWon(s.priceLimit, false) + ' 이하)을 충족합니다.');
    } else {
      noteParts.push('이 조건에서는 ' + s.label + ' 자격이 되지 않습니다: ' + s.fails.join(' / ') + '.');
    }
    noteParts.push('기본금리 연 ' + pctText(s.baseRatePct) + '에서 우대금리 ' + s.preferencePct + '%p를 빼 연 ' + pctText(s.ratePct) +
      (s.floorPct > 0 ? ' (최저 ' + pctText(s.floorPct) + ' 적용)' : '') + '로 계산했습니다.');
    if (r.bestKey && r.bestKey !== s.key) {
      var best = null;
      for (var bi = 0; bi < r.list.length; bi++) if (r.list[bi].key === r.bestKey) best = r.list[bi];
      if (best) noteParts.push('자격을 충족하는 상품 중 금리가 가장 낮은 쪽은 ' + best.label + '(연 ' + pctText(best.ratePct) + ')입니다.');
    }
    UI.text('hl-note', noteParts.join(' '));
    listWarnings('hl-warning', r.warnings);

    /* 상품 비교표 */
    var compareRows = r.list.map(function (p) {
      var cls = p.key === s.key ? ' class="is-highlight"' : '';
      var elig = p.eligible ? '충족' : '미달';
      var rate = pctText(p.ratePct) + ' <span style="color:var(--muted,#6b7280)">(우대 ' + p.preferencePct + '%p)</span>';
      return '<tr' + cls + '><td>' + UI.escape(p.label) + '</td><td>' + UI.escape(elig) + '</td><td>' +
        UI.escape(wonText(p.limit)) + '</td><td>' + rate + '</td><td>' +
        UI.escape(wonText(p.schedule.firstPayment)) + '</td><td>' + UI.escape(wonText(p.schedule.totalInterest)) + '</td></tr>';
    }).join('');
    UI.html('hl-compare-body', compareRows);

    var cmpNote = r.mode === 'rent'
      ? '버팀목·신생아 특례 버팀목을 같은 보증금·소득으로 비교했습니다. 월 상환액은 각 상품의 예상 한도(또는 희망금액)를 그 만기·상환방식으로 갚는 경우입니다.'
      : '디딤돌·신생아 특례 디딤돌·보금자리론을 같은 소득·순자산·주택가격으로 비교했습니다. 월 상환액은 각 상품의 예상 한도(또는 희망금액)를 그 만기·상환방식으로 갚는 경우라 대출금이 다르면 상환액 차이에 대출금 차이가 섞여 있습니다.';
    if (r.mode === 'purchase' && !isChecked('hl-newborn')) cmpNote += ' 신생아 특례는 ‘신생아 있음(2년 내 출산)’을 체크해야 자격이 충족됩니다.';
    UI.text('hl-compare-note', cmpNote);

    /* 상환방식 비교표 */
    var methodRows = r.methodRows.map(function (m) {
      var sch = m.schedule;
      var cls = m.key === r.method ? ' class="is-highlight"' : '';
      return '<tr' + cls + '><td>' + UI.escape(m.label) + '</td><td>' + UI.escape(wonText(sch.firstPayment)) +
        '</td><td>' + UI.escape(wonText(sch.lastPayment)) + '</td><td>' + UI.escape(wonText(sch.totalInterest)) +
        '</td><td>' + UI.escape(wonText(sch.totalPayment)) + '</td></tr>';
    }).join('');
    UI.html('hl-method-body', methodRows);

    /* 계산 내역 */
    var detail = [
      row('상품', s.label + (s.eligible ? ' (자격 충족)' : ' (자격 미달)')),
      row('부부합산 연소득', wonText(lastInput.income) + ' / 기준 ' + wonText(s.incomeLimit) + ' 이하'),
      row('부부합산 순자산', wonText(lastInput.netWorth) + (s.netWorthLimit > 0 ? ' / 기준 ' + wonText(s.netWorthLimit) + ' 이하' : ' / 순자산 요건 없음')),
      row(r.mode === 'rent' ? '전세보증금' : '주택가격(평가액)', wonText(lastInput.price) + ' / 기준 ' + wonText(s.priceLimit) + ' 이하'),
      row('상품 한도', wonText(s.cap)),
      row('LTV 적용', s.ltvPct + '% (' + (r.region === 'local' ? '지방' : '수도권') + (lastInput.firstTime ? ' · 생애최초' : '') + ')')
    ];
    if (s.dtiLimit != null) detail.push(row('DTI 60% 한도 (원리금균등 기준)', wonText(s.dtiLimit)));
    if (s.depositRatioPct != null) detail.push(row('보증금 대출비율', s.depositRatioPct + '% → ' + wonText(s.ltvLimit)));
    detail.push(row('예상 한도', wonText(s.limit), { bold: true }));
    detail.push(row('희망 대출금', lastInput.loanAmount > 0 ? wonText(lastInput.loanAmount) : '입력 없음 (한도 전액 기준)'));
    detail.push(row('계산 대출금', wonText(s.loan), { accent: true }));
    detail.push(row('기본금리 (연)', pctText(s.baseRatePct) + (r.region === 'local' ? ' (지방 -0.2%p 반영)' : '')));
    detail.push(row('우대금리', (s.preferencePct > 0 ? '-' : '') + s.preferencePct + '%p' + (s.floorPct > 0 ? ' (최저금리 ' + pctText(s.floorPct) + ')' : '')));
    detail.push(row('적용 금리 (연)', pctText(s.ratePct), { accent: true }));
    detail.push(row('만기 · 상환방식', s.years + '년 (' + s.months + '개월) · ' + s.schedule.methodLabel));
    detail.push(row('월 상환액', methodText(s.schedule, s.schedule.method)));
    detail.push(row('총 이자', wonText(s.schedule.totalInterest)));
    detail.push(row('총 상환액', wonText(s.schedule.totalPayment), { accent: true }));
    UI.html('hl-breakdown-body', detail.join(''));

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('hl-form')) return;

    ['hl-income', 'hl-networth', 'hl-price', 'hl-loan'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    var form = $('hl-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    function onModeChange() {
      var mode = currentMode();
      if (mode === 'purchase') {
        setRadio('hlprod', productRadioId(purchaseProduct));
      } else {
        setRadio('hlprod', productRadioId(rentProduct));
      }
      syncMode();
      render();
    }
    ['hl-mode-purchase', 'hl-mode-rent'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', onModeChange);
    });
    var prodIds = PRODUCT_KEYS_PURCHASE.concat(PRODUCT_KEYS_RENT).map(productRadioId);
    prodIds.forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', function () {
        var mode = currentMode();
        if (mode === 'purchase') purchaseProduct = currentProduct('purchase');
        else rentProduct = currentProduct('rent');
        render();
      });
    });
    ['hl-region', 'hl-years', 'hl-children', 'hl-savings'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'housing-loan.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-housing-loan-' + SHARE.stamp() + '.png'; },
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

    syncMode();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
