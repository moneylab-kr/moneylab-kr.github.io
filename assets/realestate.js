/* =========================================================
   부동산 취득세·중개보수(복비) 계산기 페이지 로직
   - 계산은 calc-core.js의 Calc.realestateCalc 에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function textVal(id) { var el = $(id); return el ? String(el.value) : ''; }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastResult = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentMode() {
    return checked('mode-rent') ? 'rent' : 'sale';
  }

  function currentAreaOver85() {
    return checked('area-over');
  }

  function currentHouseKey() {
    var key = textVal('re-house');
    return Calc.ACQ_HOUSES[key] ? key : 'one';
  }

  function currentFirst() {
    var v = textVal('re-first');
    if (v === '300' || v === '300u') return { firstTime: true, firstLimit: 3000000 };
    if (v === '200') return { firstTime: true, firstLimit: 2000000 };
    return { firstTime: false, firstLimit: 2000000 };
  }

  function currentVat() {
    return checked('vat-simple') ? 'simple' : 'general';
  }

  function collectInput() {
    var first = currentFirst();
    return {
      mode: currentMode(),
      price: val('re-price'),
      houseKey: currentHouseKey(),
      areaOver85: currentAreaOver85(),
      firstTime: first.firstTime,
      firstLimit: first.firstLimit,
      deposit: val('re-deposit'),
      monthlyRent: val('re-monthly'),
      vatKey: currentVat()
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    var input = collectInput();
    var params = { mode: input.mode };
    if (input.mode === 'sale') {
      params.price = input.price;
      params.house = input.houseKey;
      params.area = input.areaOver85 ? 'over' : 'under';
      params.first = input.firstTime ? (input.firstLimit === 3000000 ? '300' : '200') : 'none';
    } else {
      params.deposit = input.deposit;
      params.rent = input.monthlyRent;
    }
    params.vat = input.vatKey;
    return params;
  }

  function checkRadio(id) {
    var el = $(id);
    if (el) { el.checked = true; return true; }
    return false;
  }

  function applyParams(q) {
    var applied = false;

    if (q.mode === 'sale' && checkRadio('mode-sale')) applied = true;
    if (q.mode === 'rent' && checkRadio('mode-rent')) applied = true;

    if (q.price != null && $('re-price')) {
      var price = UI.parse(q.price);
      if (price > 0) {
        $('re-price').value = UI.won(price);
        applied = true;
      }
    }
    if (q.deposit != null && $('re-deposit')) {
      var deposit = UI.parse(q.deposit);
      if (deposit >= 0) {
        $('re-deposit').value = UI.won(deposit);
        applied = true;
      }
    }
    if (q.rent != null && $('re-monthly')) {
      var rent = UI.parse(q.rent);
      if (rent >= 0) {
        $('re-monthly').value = UI.won(rent);
        applied = true;
      }
    }
    if (q.house != null && $('re-house') && Calc.ACQ_HOUSES[q.house]) {
      $('re-house').value = q.house;
      applied = true;
    }
    if (q.area === 'over' && checkRadio('area-over')) applied = true;
    if (q.area === 'under' && checkRadio('area-under')) applied = true;
    if (q.first != null && $('re-first')) {
      var f = String(q.first);
      if (f === 'none' || f === '200' || f === '300' || f === '300u') {
        $('re-first').value = f;
        applied = true;
      }
    }
    if (q.vat === 'simple' && checkRadio('vat-simple')) applied = true;
    if (q.vat === 'general' && checkRadio('vat-general')) applied = true;

    return applied;
  }

  function recoValues() {
    var input = collectInput();
    return {
      price: input.mode === 'sale' ? input.price : 0,
      deposit: input.deposit,
      rent: input.monthlyRent
    };
  }

  /* ---------- 표 ---------- */
  function renderAcqTable(r) {
    var body = $('acq-body');
    if (!body) return;
    var acq = r.acq;
    if (!acq.valid) {
      body.innerHTML = '<tr><td colspan="3" class="muted-nowrap">취득가액을 입력하면 세목별 내역이 표시됩니다.</td></tr>';
      return;
    }

    var rows = [];
    rows.push(['과세표준 (취득가액)', UI.won(acq.price) + '원', '사실상 취득가격']);
    rows.push(['적용 취득세율', UI.pct(acq.ratePct, 4), acq.surcharge ? '다주택 중과' : (acq.firstTime ? '생애최초 · 표준세율' : '표준세율')]);
    rows.push(['산출 취득세', UI.won(acq.acquisitionTax) + '원', UI.pct(acq.ratePct, 4) + ' × 취득가액']);

    if (acq.relief > 0) {
      rows.push(['생애최초 감면', '− ' + UI.won(acq.relief) + '원', '한도 ' + UI.won(acq.firstLimit) + '원']);
      rows.push(['납부 취득세', UI.won(acq.taxAfterRelief) + '원', '감면 반영']);
    }
    rows.push(['지방교육세', UI.won(acq.educationTax) + '원',
      (acq.surcharge ? '중과 0.4% 고정' : '취득세율의 10% (' + UI.pct(acq.eduRatePct, 3) + ')') +
      (acq.relief > 0 ? ' · 감면율 반영' : '')]);

    if (acq.areaOver85) {
      rows.push(['농어촌특별세', UI.won(acq.ruralTax) + '원',
        UI.pct(acq.ruralRatePct, 2) + ' × 취득가액' + (acq.ruralReliefTax > 0 ? ' + 감면액 20%' : '')]);
    } else {
      rows.push(['농어촌특별세', '비과세', '전용 85㎡ 이하']);
    }

    body.innerHTML = rows.map(function (row, i) {
      var cls = i === rows.length - 1 ? '' : '';
      return '<tr' + cls + '><td>' + UI.escape(row[0]) + '</td><td>' + row[1] + '</td><td class="muted-nowrap note-col">' + UI.escape(row[2]) + '</td></tr>';
    }).join('') +
      '<tr class="is-highlight"><td>취득세 등 합계</td><td>' + UI.won(acq.total) + '원</td><td class="muted-nowrap note-col">취득가액의 ' + UI.pct(acq.totalRatePct, 2) + '</td></tr>';
  }

  function renderFeeTable(r) {
    var body = $('fee-body');
    if (!body) return;
    var fee = r.fee;

    if (fee.dealAmount <= 0) {
      body.innerHTML = '<tr><td colspan="3" class="muted-nowrap">' +
        (r.mode === 'rent' ? '보증금이나 월세를 입력하면 계산됩니다.' : '취득가액을 입력하면 계산됩니다.') +
        '</td></tr>';
      return;
    }

    var rows = [];
    if (r.mode === 'rent') {
      var input = collectInput();
      rows.push(['보증금 + 월세', UI.won(input.deposit) + '원 + ' + UI.won(input.monthlyRent) + '원',
        input.monthlyRent > 0 ? '월세 × ' + fee.rentFactor : '전세']);
      rows.push(['환산 거래금액', UI.won(fee.dealAmount) + '원',
        input.monthlyRent > 0 ? '보증금 + 월세 × ' + fee.rentFactor : '보증금과 같음']);
    } else {
      rows.push(['거래금액 (매매가)', UI.won(fee.dealAmount) + '원', '매매·교환']);
    }

    rows.push(['적용 상한요율', UI.pct(fee.ratePct, 1), fee.bandLabel]);
    rows.push(['중개보수 상한', UI.won(fee.fee) + '원',
      fee.capApplied ? '한도액 ' + UI.won(fee.cap) + '원 적용' : '거래금액 × 상한요율']);
    rows.push(['부가가치세', UI.won(fee.vat) + '원', fee.vatLabel]);

    body.innerHTML = rows.map(function (row) {
      return '<tr><td>' + UI.escape(row[0]) + '</td><td>' + row[1] + '</td><td class="muted-nowrap note-col">' + UI.escape(row[2]) + '</td></tr>';
    }).join('') +
      '<tr class="is-highlight"><td>중개보수 합계</td><td>' + UI.won(fee.total) + '원</td><td class="muted-nowrap note-col">부가세 포함</td></tr>';
  }

  function renderPriceTable() {
    var body = $('price-table-body');
    if (!body) return;
    var prices = [300000000, 500000000, 600000000, 700000000, 800000000, 900000000, 1200000000];
    body.innerHTML = prices.map(function (p) {
      var under = Calc.acquisitionTaxOf({ price: p, houseKey: 'one', areaOver85: false });
      var over = Calc.acquisitionTaxOf({ price: p, houseKey: 'one', areaOver85: true });
      return '<tr><td>' + UI.shortWon(p) + '</td><td class="note-col">' + UI.pct(under.ratePct, 4) + '</td>' +
        '<td>' + UI.won(under.total) + '원</td><td>' + UI.won(over.total) + '원</td></tr>';
    }).join('');
  }

  /* ---------- 화면 렌더 ---------- */
  function render() {
    var mode = currentMode();
    var salePanel = $('panel-sale');
    var rentPanel = $('panel-rent');
    if (salePanel) salePanel.hidden = mode !== 'sale';
    if (rentPanel) rentPanel.hidden = mode !== 'rent';

    var acqCard = $('acq-detail');
    if (acqCard) acqCard.hidden = mode !== 'sale';

    var input = collectInput();
    var r = Calc.realestateCalc(input);
    lastResult = r;

    var fee = r.fee;
    var acq = r.acq;

    /* 조건 한 줄 */
    if (mode === 'sale') {
      UI.text('out-cond', (acq.firstTime ? '생애최초 · ' : '') + acq.houseShortLabel + ' · ' +
        (acq.areaOver85 ? '85㎡ 초과' : '85㎡ 이하') + ' · ' + fee.vatLabel);
    } else {
      UI.text('out-cond', '임대차 · ' + fee.vatLabel);
    }

    /* 히어로 */
    if (mode === 'sale') {
      UI.text('out-hero-label', '총 필요 현금');
      if (acq.price <= 0) {
        UI.text('out-hero', '—');
        UI.text('out-hero-sub', '취득가액을 입력하면 취득세와 중개보수를 더한 필요 현금을 계산합니다.');
      } else {
        UI.text('out-hero', UI.won(r.cash.total) + '원');
        UI.text('out-hero-sub', '매매가 ' + UI.won(r.cash.price) + '원 + 취득세 등 ' +
          UI.won(r.cash.taxTotal) + '원 + 중개보수 ' + UI.won(r.cash.feeTotal) + '원');
      }
    } else {
      UI.text('out-hero-label', '중개보수 합계');
      if (fee.dealAmount <= 0) {
        UI.text('out-hero', '—');
        UI.text('out-hero-sub', '보증금이나 월세를 입력하면 법정 상한 중개보수를 계산합니다.');
      } else {
        UI.text('out-hero', UI.won(fee.total) + '원');
        UI.text('out-hero-sub', '상한요율 ' + UI.pct(fee.ratePct, 1) + ' × 환산 거래금액 ' +
          UI.won(fee.dealAmount) + '원 · 부가세 ' + UI.won(fee.vat) + '원 포함');
      }
    }

    /* 스탯 */
    if (mode === 'sale') {
      UI.text('out-acq-label', acq.relief > 0 ? '취득세 등 합계 (감면 후)' : '취득세 등 합계');
    } else {
      UI.text('out-acq-label', '중개보수 (공급가액)');
    }
    UI.text('out-rate-label', mode === 'sale' ? '적용 취득세율' : '적용 상한요율');
    UI.text('out-fee-label', '중개보수 (부가세 포함)');
    UI.text('out-cash-label', mode === 'sale' ? '매매가 대비 추가 비용' : '환산 거래금액');

    if (mode === 'sale') {
      UI.text('out-acq-total', acq.valid ? UI.won(acq.total) + '원' : '—');
      UI.text('out-acq-sub', acq.valid
        ? '취득세 ' + UI.won(acq.taxAfterRelief) + ' · 교육세 ' + UI.won(acq.educationTax) +
          (acq.ruralTax > 0 ? ' · 농특세 ' + UI.won(acq.ruralTax) : '')
        : '취득가액을 입력하세요');
    } else {
      UI.text('out-acq-total', UI.won(fee.fee) + '원');
      UI.text('out-acq-sub', '중개보수 공급가액');
    }
    UI.text('out-acq-rate', acq.valid && mode === 'sale' ? UI.pct(acq.ratePct, 4) : UI.pct(fee.ratePct, 1));
    UI.text('out-acq-rate-sub', mode === 'sale'
      ? (acq.surcharge ? '다주택 중과세율' : '주택 표준세율')
      : '임대차 상한요율');

    UI.text('out-fee-total', fee.dealAmount > 0 ? UI.won(fee.total) + '원' : '—');
    UI.text('out-fee-sub', fee.dealAmount > 0
      ? UI.won(fee.fee) + '원 + 부가세 ' + UI.won(fee.vat) + '원'
      : '거래금액을 입력하세요');

    if (r.cash) {
      UI.text('out-cash', UI.won(r.cash.extraTotal) + '원');
      UI.text('out-cash-sub', '취득세 등 ' + UI.won(r.cash.taxTotal) + ' · 중개보수 ' +
        UI.won(r.cash.feeTotal) + ' · 매매가의 ' + UI.pct(r.cash.extraRatePct, 2));
    } else if (fee.dealAmount > 0) {
      UI.text('out-cash', UI.won(fee.dealAmount) + '원');
      UI.text('out-cash-sub', fee.rentFactor > 0
        ? '보증금 + 월세 × ' + fee.rentFactor
        : '전세 보증금');
    } else {
      UI.text('out-cash', '—');
      UI.text('out-cash-sub', '거래금액을 입력하세요');
    }

    /* 경고 */
    var box = $('re-warning');
    if (box) {
      if (r.warnings.length) {
        box.hidden = false;
        box.innerHTML = r.warnings.map(function (t) {
          return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>';
        }).join('');
      } else {
        box.hidden = true;
        box.innerHTML = '';
      }
    }

    renderAcqTable(r);
    renderFeeTable(r);
    renderPriceTable();

    /* 규칙 한 줄 */
    if (mode === 'sale' && acq.valid) {
      var rule = '취득가액 ' + UI.won(acq.price) + '원에 ' + UI.pct(acq.ratePct, 4) + '를 적용해 취득세 ' +
        UI.won(acq.acquisitionTax) + '원';
      if (acq.relief > 0) rule += ', 생애최초 감면 ' + UI.won(acq.relief) + '원';
      rule += '이 나옵니다. 여기에 지방교육세 ' + UI.won(acq.educationTax) + '원' +
        (acq.areaOver85 ? '과 농어촌특별세 ' + UI.won(acq.ruralTax) + '원' : '') +
        '을 더한 ' + UI.won(acq.total) + '원이 취득세 등 합계이고, 중개보수 ' +
        UI.won(fee.total) + '원(부가세 포함)까지 더하면 ' + UI.won(r.cash.total) + '원이 필요합니다.';
      UI.text('out-rule', rule);
    } else if (mode === 'rent' && fee.dealAmount > 0) {
      UI.text('out-rule', '거래금액 ' + UI.won(fee.dealAmount) + '원에 상한요율 ' + UI.pct(fee.ratePct, 1) +
        '를 곱한 ' + UI.won(fee.rawFee) + '원' + (fee.capApplied ? '이 한도액 ' + UI.won(fee.cap) + '원을 넘어 한도액까지만' : '') +
        '이 상한입니다. 부가세 ' + UI.won(fee.vat) + '원을 더하면 ' + UI.won(fee.total) + '원입니다.');
    } else {
      UI.text('out-rule', '중개보수는 법정 상한이고, 실제 금액은 이 범위 안에서 중개사와 협의해 정합니다.');
    }

    /* 요약 문장 */
    if (mode === 'sale' && acq.valid) {
      UI.text('re-summary', '취득가액 ' + UI.won(acq.price) + '원, ' + acq.houseLabel +
        (acq.firstTime ? ' · 생애최초 감면' : '') + ', 전용 ' + (acq.areaOver85 ? '85㎡ 초과' : '85㎡ 이하') +
        ' 기준으로 취득세 등 ' + UI.won(acq.total) + '원(취득세 ' + UI.won(acq.taxAfterRelief) +
        ', 지방교육세 ' + UI.won(acq.educationTax) +
        (acq.areaOver85 ? ', 농어촌특별세 ' + UI.won(acq.ruralTax) : '') +
        '), 중개보수 ' + UI.won(fee.total) + '원(' + fee.vatLabel + ')을 더하면 총 필요 현금은 ' +
        UI.won(r.cash.total) + '원입니다. 모든 결과는 2026년 12월 기준 세법과 상한요율로 계산한 참고값입니다.');
    } else if (mode === 'rent' && fee.dealAmount > 0) {
      UI.text('re-summary', '환산 거래금액 ' + UI.won(fee.dealAmount) + '원(' + (fee.rentFactor === 70 ? '보증금 + 월세 × 70' : (fee.rentFactor === 100 ? '보증금 + 월세 × 100' : '전세 보증금')) +
        ')의 임대차 상한요율은 ' + UI.pct(fee.ratePct, 1) + '이고 중개보수 상한은 ' + UI.won(fee.fee) +
        '원, ' + fee.vatLabel + '를 더하면 ' + UI.won(fee.total) + '원입니다. 실제 금액은 이 상한 안에서 협의해 정합니다.');
    } else {
      UI.text('re-summary', '금액을 입력하면 취득세와 중개보수 상한을 함께 계산합니다. 결과는 2026년 12월 기준 참고값입니다.');
    }

    /* 결과 요약 텍스트 */
    if (mode === 'sale' && acq.valid) {
      lastSummary =
        '[세후지갑 부동산 취득세·중개보수 계산기]\n' +
        '조건: 취득가액 ' + UI.won(acq.price) + '원 · ' + acq.houseLabel +
        (acq.firstTime ? ' · 생애최초 감면(' + UI.won(acq.firstLimit) + '원 한도)' : '') +
        ' · 전용 ' + (acq.areaOver85 ? '85㎡ 초과' : '85㎡ 이하') + '\n' +
        '· 취득세율: ' + UI.pct(acq.ratePct, 4) + (acq.surcharge ? ' (다주택 중과)' : '') + '\n' +
        '· 취득세: ' + UI.won(acq.taxAfterRelief) + '원' +
        (acq.relief > 0 ? ' (산출 ' + UI.won(acq.acquisitionTax) + '원 − 감면 ' + UI.won(acq.relief) + '원)' : '') + '\n' +
        '· 지방교육세: ' + UI.won(acq.educationTax) + '원\n' +
        '· 농어촌특별세: ' + (acq.areaOver85 ? UI.won(acq.ruralTax) + '원' : '비과세') + '\n' +
        '· 취득세 등 합계: ' + UI.won(acq.total) + '원\n' +
        '· 중개보수 상한: ' + UI.won(fee.fee) + '원 (' + UI.pct(fee.ratePct, 1) + ', ' + fee.vatLabel + ' 포함 ' + UI.won(fee.total) + '원)\n' +
        '· 총 필요 현금: ' + UI.won(r.cash.total) + '원 (매매가 + 취득세 등 + 중개보수)';
      lastCard = {
        title: '부동산 취득세·중개보수',
        subtitle: '취득가액 ' + UI.won(acq.price) + '원 · ' + acq.houseShortLabel +
          (acq.firstTime ? ' · 생애최초' : '') + ' · ' + (acq.areaOver85 ? '85㎡ 초과' : '85㎡ 이하'),
        headline: {
          label: '총 필요 현금',
          value: UI.won(r.cash.total) + '원',
          sub: '매매가 ' + UI.won(acq.price) + '원 + 취득세 등 ' + UI.won(acq.total) + '원 + 중개보수 ' + UI.won(fee.total) + '원'
        },
        rows: [
          { label: '취득세' + (acq.relief > 0 ? ' (감면 후)' : ''), value: UI.won(acq.taxAfterRelief) + '원' },
          { label: '지방교육세', value: UI.won(acq.educationTax) + '원' },
          { label: '농어촌특별세', value: acq.areaOver85 ? UI.won(acq.ruralTax) + '원' : '비과세' },
          { label: '취득세율', value: UI.pct(acq.ratePct, 4) },
          { label: '중개보수 (' + fee.vatLabel + ' 포함)', value: UI.won(fee.total) + '원' }
        ],
        notes: [
          '2026년 12월 기준 지방세법·농어촌특별세법·지방세특례제한법과 공인중개사법 시행규칙 상한요율입니다.',
          '실제 세액은 시가표준액·세대 주택 수 판정·감면 요건에 따라 달라질 수 있습니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else if (mode === 'rent' && fee.dealAmount > 0) {
      lastSummary =
        '[세후지갑 부동산 중개보수 계산기]\n' +
        '조건: 보증금 ' + UI.won(UI.parse($('re-deposit').value)) + '원 · 월세 ' +
        UI.won(UI.parse($('re-monthly').value)) + '원 (' + fee.vatLabel + ')\n' +
        '· 환산 거래금액: ' + UI.won(fee.dealAmount) + '원 (월세 × ' + fee.rentFactor + ')\n' +
        '· 상한요율: ' + UI.pct(fee.ratePct, 1) + ' (' + fee.bandLabel + ')\n' +
        '· 중개보수 상한: ' + UI.won(fee.fee) + '원\n' +
        '· 부가세: ' + UI.won(fee.vat) + '원\n' +
        '· 합계: ' + UI.won(fee.total) + '원';
      lastCard = {
        title: '부동산 중개보수',
        subtitle: '보증금 ' + UI.won(UI.parse($('re-deposit').value)) + '원 · 월세 ' +
          UI.won(UI.parse($('re-monthly').value)) + '원',
        headline: {
          label: '중개보수 상한 (부가세 포함)',
          value: UI.won(fee.total) + '원',
          sub: '공급가액 ' + UI.won(fee.fee) + '원 + 부가세 ' + UI.won(fee.vat) + '원'
        },
        rows: [
          { label: '환산 거래금액', value: UI.won(fee.dealAmount) + '원' },
          { label: '상한요율', value: UI.pct(fee.ratePct, 1) },
          { label: '중개보수 상한', value: UI.won(fee.fee) + '원' },
          { label: '부가가치세', value: UI.won(fee.vat) + '원 (' + fee.vatLabel + ')' },
          { label: '합계', value: UI.won(fee.total) + '원' }
        ],
        notes: [
          '공인중개사법 시행규칙 제20조·별표 1 임대차 상한요율입니다.',
          '실제 중개보수는 이 상한 안에서 중개사와 협의해 정합니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      lastSummary = '';
      lastCard = null;
    }

    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('re-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    UI.bindNumberInput($('re-price'), render);
    UI.bindNumberInput($('re-deposit'), render);
    UI.bindNumberInput($('re-monthly'), render);

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    var modeRadios = ['mode-sale', 'mode-rent'];
    for (var i = 0; i < modeRadios.length; i++) {
      var el = $(modeRadios[i]);
      if (el) el.addEventListener('change', render);
    }

    if (SHARE) {
      SHARE.init({
        page: 'realestate.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-realestate-' + SHARE.stamp() + '.png'; },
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
