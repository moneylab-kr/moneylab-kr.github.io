/* =========================================================
   자동차세 연납 · 취득세 계산기 페이지 로직 (car.html)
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

  var PREPAY_KEYS = ['jan', 'mar', 'jun', 'sep'];
  var ACQ_TYPES = (typeof Calc !== 'undefined' && Calc.CAR_ACQ) ? Calc.CAR_ACQ.types : {};

  /* ---------- 입력 읽기 ---------- */
  function readTab() { return checked('tab-acq') ? 'acq' : 'tax'; }
  function readKind() { return checked('car-kind-ev') ? 'ev' : 'ice'; }

  function readPrepay() {
    for (var i = 0; i < PREPAY_KEYS.length; i++) {
      if (checked('prepay-' + PREPAY_KEYS[i])) return PREPAY_KEYS[i];
    }
    return 'jan';
  }

  function readTaxInput() {
    return { kind: readKind(), cc: val('car-cc'), age: val('car-age'), prepay: readPrepay() };
  }

  function readYear() { return checked('acq-year-2027') ? 2027 : 2026; }
  function readPriceMode() { return checked('pmode-base') ? 'base' : 'new'; }

  function readAcqInput() {
    return {
      priceMode: readPriceMode(),
      price: val('acq-price'),
      carType: selected('acq-type') || 'ice',
      year: readYear(),
      evReform: checked('acq-ev-reform'),
      children: val('acq-children'),
      cc: val('acq-cc'),
      bondRegion: selected('bond-region') || 'seoul',
      bondDiscountPct: val('bond-discount')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      tab: readTab(),
      kind: readKind(),
      cc: val('car-cc'),
      age: val('car-age'),
      prepay: readPrepay(),
      pmode: readPriceMode(),
      price: val('acq-price'),
      ctype: selected('acq-type') || 'ice',
      cyear: String(readYear()),
      evreform: checked('acq-ev-reform') ? '1' : '0',
      kids: selected('acq-children') || '0',
      acc: val('acq-cc'),
      bregion: selected('bond-region') || 'seoul',
      bdisc: val('bond-discount')
    };
  }

  function checkRadio(id) { var el = $(id); if (el) el.checked = true; }
  function selectRadio(ids, targetId) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = ids[i] === targetId;
    }
  }

  function applyParams(q) {
    var applied = false;
    if (q.tab === 'tax' || q.tab === 'acq') {
      selectRadio(['tab-tax', 'tab-acq'], q.tab === 'acq' ? 'tab-acq' : 'tab-tax');
      applied = true;
    }
    if (q.kind === 'ice' || q.kind === 'ev') {
      selectRadio(['car-kind-ice', 'car-kind-ev'], q.kind === 'ev' ? 'car-kind-ev' : 'car-kind-ice');
      applied = true;
    }
    if (q.cc != null && q.cc !== '' && $('car-cc')) { $('car-cc').value = UI.won(UI.parse(q.cc)); applied = true; }
    if (q.age != null && q.age !== '' && $('car-age')) { $('car-age').value = String(UI.parse(q.age)); applied = true; }
    if (PREPAY_KEYS.indexOf(q.prepay) >= 0) {
      selectRadio(['prepay-jan', 'prepay-mar', 'prepay-jun', 'prepay-sep'], 'prepay-' + q.prepay);
      applied = true;
    }
    if (q.pmode === 'new' || q.pmode === 'base') {
      selectRadio(['pmode-new', 'pmode-base'], q.pmode === 'base' ? 'pmode-base' : 'pmode-new');
      applied = true;
    }
    if (q.price != null && q.price !== '' && $('acq-price')) { $('acq-price').value = UI.won(UI.parse(q.price)); applied = true; }
    if (q.ctype && ACQ_TYPES[q.ctype] && $('acq-type')) { $('acq-type').value = q.ctype; applied = true; }
    if (q.cyear === '2026' || q.cyear === '2027') {
      selectRadio(['acq-year-2026', 'acq-year-2027'], q.cyear === '2027' ? 'acq-year-2027' : 'acq-year-2026');
      applied = true;
    }
    if (q.evreform === '1' || q.evreform === '0') {
      var er = $('acq-ev-reform');
      if (er) { er.checked = q.evreform === '1'; applied = true; }
    }
    if (q.kids === '0' || q.kids === '2' || q.kids === '3') {
      if ($('acq-children')) { $('acq-children').value = q.kids; applied = true; }
    }
    if (q.acc != null && q.acc !== '' && $('acq-cc')) { $('acq-cc').value = UI.won(UI.parse(q.acc)); applied = true; }
    if (q.bregion === 'seoul' || q.bregion === 'gyeonggi' || q.bregion === 'other') {
      if ($('bond-region')) { $('bond-region').value = q.bregion; applied = true; }
    }
    var bdisc = UI.parse(q.bdisc);
    if (q.bdisc != null && q.bdisc !== '' && $('bond-discount')) { $('bond-discount').value = String(bdisc); applied = true; }
    return applied;
  }

  /* ---------- 요약·카드 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }

  function buildShareTax(r) {
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var ch = r.chosen;
    var cond = (r.kind === 'ev' ? '전기차' : (r.cc + 'cc · 차령 ' + r.ageYears + '년')) +
      ' · ' + ch.label + ' (' + ch.period + ')';
    lastSummary =
      '[세후지갑 자동차세 연납 계산기]\n' +
      '조건: ' + cond + '\n' +
      '· 연세액 (자동차세 + 지방교육세): ' + wonText(r.totalAnnual) + '\n' +
      '· 자동차세(본세): ' + wonText(r.autoTax) + (r.ageRatePct > 0 ? ' (차령 경감 ' + r.ageRatePct + '%)' : '') + '\n' +
      '· 지방교육세 30%: ' + wonText(r.eduTax) + '\n' +
      '· ' + ch.label + ' 공제: ' + wonText(ch.deduction) + ' (연세액 대비 ' + UI.pct(ch.totalRatePct, 2) + ')\n' +
      '· ' + ch.label + ' 납부액: ' + wonText(ch.afterTotal);
    lastCard = {
      title: '자동차세 연납',
      subtitle: cond,
      headline: { label: ch.label + ' 납부액 (지방교육세 포함)', value: wonText(ch.afterTotal), sub: '공제 ' + wonText(ch.deduction) + ' · 연세액 ' + wonText(r.totalAnnual) },
      rows: [
        { label: '연세액 (정기분)', value: wonText(r.totalAnnual) },
        { label: '자동차세 (본세)', value: wonText(r.autoTax) },
        { label: '지방교육세 (30%)', value: wonText(r.eduTax) },
        { label: ch.label + ' 공제액', value: wonText(ch.deduction) }
      ],
      notes: [
        '2026년 기준 지방세법 제127조·제128조, 시행령 제125조(이자율 5%) 추정치입니다.',
        '지자체 조례와 실제 고지서에 따라 수십 원~수십만 원 차이가 날 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function buildShareAcq(r) {
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = (r.priceMode === 'new' ? '차량가 ' + wonText(r.price) + ' (부가세 포함)' : '과세표준 ' + wonText(r.price)) +
      ' · ' + r.type.label + ' · ' + r.year + '년 취득' +
      (r.reduction > 0 ? ' · ' + r.reductionLabel : '');
    lastSummary =
      '[세후지갑 자동차 취득세 계산기]\n' +
      '조건: ' + cond + '\n' +
      '· 과세표준: ' + wonText(r.base) + '\n' +
      '· 산출 취득세 (' + r.ratePct + '%): ' + wonText(r.grossTax) + '\n' +
      '· 감면: ' + wonText(r.reduction) + ' (' + r.reductionLabel + ')\n' +
      '· 납부할 취득세: ' + wonText(r.tax) + '\n' +
      '· 공채 참고: ' + (r.bond.computed ? '매입 ' + wonText(r.bond.purchase) + ' · 할인 부담 ' + wonText(r.bond.discountCost) : r.bond.note) + '\n' +
      '· 실제 나가는 돈 (취득세+공채 할인): ' + wonText(r.outlay);
    lastCard = {
      title: '자동차 취득세',
      subtitle: cond,
      headline: { label: '납부할 취득세', value: wonText(r.tax), sub: '산출 ' + wonText(r.grossTax) + ' − 감면 ' + wonText(r.reduction) },
      rows: [
        { label: '과세표준', value: wonText(r.base) },
        { label: '산출 취득세 (' + r.ratePct + '%)', value: wonText(r.grossTax) },
        { label: '감면', value: wonText(r.reduction) },
        { label: '공채 할인 부담 (참고)', value: r.bond.computed ? wonText(r.bond.discountCost) : '별도 확인' }
      ],
      notes: [
        '2026년 기준 지방세법 제12조·지방세특례제한법 제66조·제67조·제22조의2 추정치입니다.',
        '지자체 조례, 감면 신청 순서, 공채 시세에 따라 달라질 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function syncShare() {
    var tab = readTab();
    if (tab === 'acq') buildShareAcq(last && last.tab === 'acq' ? last.data : null);
    else buildShareTax(last && last.tab === 'tax' ? last.data : null);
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

  /* ---------- 자동차세 렌더 ---------- */
  function renderTax() {
    var input = readTaxInput();
    var kind = input.kind;
    UI.show('car-ice-fields', kind === 'ice');
    var r = Calc.carTaxCalc(input);
    last = { tab: 'tax', data: r };

    if (!r.valid) {
      UI.text('out-car-head', '연납 시 낼 자동차세');
      UI.text('out-car-badge', '—');
      UI.html('out-car-total', '—');
      UI.text('out-car-sub', '배기량을 입력하면 자동차세가 계산됩니다.');
      UI.text('out-car-annual', '0원');
      UI.text('out-car-auto', '0원');
      UI.text('out-car-edu', '0원');
      UI.text('out-car-save', '0원');
      UI.text('out-car-note', '비영업용 승용차 기준입니다.');
      UI.html('car-schedule-body', '<tr><td colspan="5">배기량을 입력하면 시기별 연납 공제가 표시됩니다.</td></tr>');
      UI.html('car-body', '<tr><td colspan="2">배기량을 입력하면 계산 내역이 표시됩니다.</td></tr>');
      UI.text('car-summary', '');
      listWarnings('car-warning', r.warnings);
      syncShare();
      return;
    }

    var ch = r.chosen;
    UI.text('out-car-head', ch.label + ' 시 낼 자동차세');
    UI.text('out-car-badge', ch.period + ' · 연세액 대비 ' + UI.pct(ch.totalRatePct, 2) + ' 절감');
    UI.html('out-car-total', UI.won(ch.afterTotal) + '<span style="font-size:.55em;font-weight:700">원</span>');
    UI.text('out-car-sub', '연세액 ' + wonText(r.totalAnnual) + ' − 공제 ' + wonText(ch.deduction) + ' (지방교육세 포함)');
    UI.text('out-car-annual', wonText(r.totalAnnual));
    UI.text('out-car-auto', wonText(r.autoTax));
    UI.text('out-car-edu', wonText(r.eduTax));
    UI.text('out-car-save', wonText(ch.deduction));

    var note = r.kind === 'ev'
      ? '전기차 비영업용 승용자동차는 연 100,000원 정액(지방교육세 30,000원 포함 130,000원)입니다.'
      : (r.cc + 'cc × ' + r.tier.rate + '원/cc = ' + wonText(r.baseAnnual) +
         (r.ageRatePct > 0 ? ', 차령 ' + r.ageYears + '년차 경감 ' + r.ageRatePct + '% → ' + wonText(r.autoTax) : '') +
         ' · 지방교육세는 자동차세액의 30%입니다.');
    UI.text('out-car-note', note);

    /* 시기별 비교표 */
    UI.text('car-schedule-caption', '2026·2027년 연납 신고 시기별 공제 비교 (이자율 연 5%, 평년 365일·제2기분 184일 기준)');
    var srows = r.schedules.map(function (s) {
      var on = s.key === ch.key;
      var label = UI.escape(s.label) + '<br><span style="color:var(--muted);font-size:.85em">' + UI.escape(s.period) + '</span>';
      var basis = s.basis + (s.days ? ' ' + s.days + '일' : '');
      var style = on ? ' style="font-weight:750;color:var(--accent-dark)"' : '';
      return '<tr><td' + style + '>' + label + '</td><td>' + UI.escape(basis) + '</td>' +
        '<td>' + wonText(s.deduction) + '</td><td' + style + '>' + wonText(s.afterTotal) + '</td>' +
        '<td>' + UI.pct(s.totalRatePct, 2) + '</td></tr>';
    });
    UI.html('car-schedule-body', srows.join(''));

    /* 계산 내역 */
    var rows = [];
    if (r.kind === 'ev') {
      rows.push(row('차량 구분', '전기차 (비영업용 승용)'));
      rows.push(row('자동차세 (연 10만 원 정액)', wonText(r.autoTax)));
    } else {
      rows.push(row('배기량', UI.won(r.cc) + 'cc (' + r.tier.label + ', ' + r.tier.rate + '원/cc)'));
      rows.push(row('기본 연세액 (A)', wonText(r.baseAnnual)));
      rows.push(row('차령', r.ageYears + '년차' + (r.ageRatePct > 0 ? ' → 경감 ' + r.ageRatePct + '%' : ' (3년차부터 경감)')));
      rows.push(row('차령 경감 후 자동차세', wonText(r.autoTax)));
    }
    rows.push(row('+ 지방교육세 30%', wonText(r.eduTax)));
    rows.push(row('연세액 합계 (정기분)', wonText(r.totalAnnual), { bold: true }));
    rows.push(row('− ' + ch.label + ' 공제 (' + ch.period + ')', '−' + wonText(ch.deduction)));
    rows.push(row('연납 후 자동차세', wonText(ch.afterAuto)));
    rows.push(row('연납 후 지방교육세 30%', wonText(ch.afterEdu)));
    rows.push(row(ch.label + ' 납부액 (지방교육세 포함)', wonText(ch.afterTotal), { accent: true }));
    UI.html('car-body', rows.join(''));

    var msg = r.kind === 'ev'
      ? '전기차 연세액은 ' + UI.shortWon(r.totalAnnual) + '이고, ' + ch.label + '(' + ch.period + ')에 내면 ' +
        UI.shortWon(ch.deduction) + '을 빼고 ' + UI.shortWon(ch.afterTotal) + '을 냅니다.'
      : (UI.won(r.cc) + 'cc' + (r.ageRatePct > 0 ? '·차령 ' + r.ageYears + '년차' : '') + ' 차량의 연세액은 ' +
         UI.shortWon(r.totalAnnual) + '입니다. ' + ch.label + '하면 공제 ' + UI.shortWon(ch.deduction) +
         '을 받아 ' + UI.shortWon(ch.afterTotal) + '을 냅니다.');
    if (r.savings > 0) msg += ' 한 해 ' + UI.shortWon(r.savings) + ' 절약입니다.';
    UI.text('car-summary', msg);

    listWarnings('car-warning', r.warnings);
    syncShare();
  }

  /* ---------- 취득세 렌더 ---------- */
  function renderAcq() {
    var input = readAcqInput();
    var r = Calc.carAcqCalc(input);
    last = { tab: 'acq', data: r };

    UI.text('acq-price-label', r.priceMode === 'new' ? '차량 출고가 (부가세 포함)' : '취득세 과세표준 (부가세 제외)');
    var showReform = r.carType === 'ev' && r.year === 2027;
    UI.show('acq-ev-reform-wrap', showReform);
    if ($('acq-ev-reform') && !showReform) $('acq-ev-reform').checked = false;

    if (!r.valid) {
      UI.text('out-acq-badge', '—');
      UI.html('out-acq-tax', '—');
      UI.text('out-acq-sub', '차량 가격을 입력하면 취득세가 계산됩니다.');
      UI.text('out-acq-base', '0원');
      UI.text('out-acq-gross', '0원');
      UI.text('out-acq-reduce', '0원');
      UI.text('out-acq-bond', '0원');
      UI.text('out-acq-outlay', '0원');
      UI.html('acq-body', '<tr><td colspan="2">차량 가격을 입력하면 계산 내역이 표시됩니다.</td></tr>');
      UI.text('acq-bond-note', '');
      UI.text('acq-summary', '');
      listWarnings('acq-warning', r.warnings);
      syncShare();
      return;
    }

    UI.text('out-acq-badge', r.type.label + ' · ' + r.ratePct + '% · ' + r.year + '년 취득');
    UI.html('out-acq-tax', UI.won(r.tax) + '<span style="font-size:.55em;font-weight:700">원</span>');
    UI.text('out-acq-sub', '산출 ' + wonText(r.grossTax) + ' − 감면 ' + wonText(r.reduction) +
      (r.bond.computed && r.bond.discountCost > 0 ? ' · 공채 할인 포함 ' + wonText(r.outlay) : ''));
    UI.text('out-acq-base', wonText(r.base));
    UI.text('out-acq-gross', wonText(r.grossTax));
    UI.text('out-acq-reduce', wonText(r.reduction));
    UI.text('out-acq-bond', r.bond.computed ? wonText(r.bond.discountCost) : '별도 확인');
    UI.text('out-acq-outlay', wonText(r.outlay));

    var rows = [];
    if (r.priceMode === 'new') {
      rows.push(row('차량 출고가 (부가세 포함)', wonText(r.price)));
      rows.push(row('− 부가가치세 (÷ 1.1)', '과세표준 ' + wonText(r.base)));
    } else {
      rows.push(row('취득세 과세표준 (직접 입력)', wonText(r.base)));
    }
    rows.push(row('차종 · 세율', r.type.label + ' · ' + r.ratePct + '%'));
    rows.push(row('산출 취득세', wonText(r.grossTax)));
    if (r.reduction > 0) {
      rows.push(row('− ' + r.reductionLabel, '−' + wonText(r.reduction)));
      if (r.reductionNote) rows.push(row('감면 조건', r.reductionNote));
    } else {
      rows.push(row('감면', '해당 없음'));
    }
    rows.push(row('납부할 취득세', wonText(r.tax), { bold: true }));
    rows.push(row('지방교육세 · 농어촌특별세', '없음 (자동차 취득세)'));
    if (r.bond.computed) {
      rows.push(row('공채 매입액 (' + r.bond.ratePct + '%, 참고)', wonText(r.bond.purchase)));
      rows.push(row('공채 즉시 매도 할인 부담 (' + r.bond.discountPct + '%, 예상)', wonText(r.bond.discountCost)));
    }
    rows.push(row('실제 나가는 돈 (취득세 + 공채 할인)', wonText(r.outlay), { accent: true }));
    UI.html('acq-body', rows.join(''));

    UI.text('acq-bond-note', r.bond.note + (r.bond.computed && r.bond.purchase > 0
      ? ' 매입액 전체가 아니라 할인율만큼만 실제 비용입니다.' : ''));

    var msg = r.type.label + ' ' + r.year + '년 취득 기준으로 과세표준 ' + UI.shortWon(r.base) + '에 ' +
      r.ratePct + '%를 곱해 산출 취득세 ' + UI.shortWon(r.grossTax) + '이 나왔습니다. ';
    if (r.reduction > 0) msg += r.reductionLabel + '으로 ' + UI.shortWon(r.reduction) + '을 빼고 ';
    msg += '납부할 취득세는 ' + UI.shortWon(r.tax) + '입니다.';
    if (r.bond.computed && r.bond.discountCost > 0) {
      msg += ' 공채 즉시 매도 할인 ' + UI.shortWon(r.bond.discountCost) + '을 더하면 실제 부담은 ' + UI.shortWon(r.outlay) + '입니다.';
    }
    UI.text('acq-summary', msg);

    listWarnings('acq-warning', r.warnings);
    syncShare();
  }

  /* ---------- 탭 전환 ---------- */
  function syncTabs() {
    var acq = readTab() === 'acq';
    UI.show('tax-grid', !acq);
    UI.show('acq-grid', acq);
    UI.show('car-schedule-card', !acq);
    UI.show('car-detail-card', !acq);
    UI.show('acq-detail-card', acq);
  }

  function render() {
    syncTabs();
    var tab = readTab();
    if (tab === 'acq') renderAcq();
    else renderTax();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    ['car-cc', 'car-age', 'acq-price', 'acq-cc'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['bond-discount'].forEach(function (id) {
      UI.bindDecimalInput($(id), render);
    });

    ['car-form', 'acq-form'].forEach(function (id) {
      var form = $(id);
      if (!form) return;
      form.addEventListener('input', render);
      form.addEventListener('change', render);
      UI.bindChips(form, render);
    });

    ['tab-tax', 'tab-acq', 'car-kind-ice', 'car-kind-ev', 'prepay-jan', 'prepay-mar', 'prepay-jun', 'prepay-sep',
      'pmode-new', 'pmode-base', 'acq-type', 'acq-year-2026', 'acq-year-2027', 'acq-ev-reform',
      'acq-children', 'bond-region'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'car.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: function () { return {}; },
        filename: function () { return 'moneylab-car-' + SHARE.stamp() + '.png'; },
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
