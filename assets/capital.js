/* =========================================================
   양도소득세 계산기 페이지 로직
   - 계산은 calc-core.js의 Calc.capitalGainTax 에서만 합니다.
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
  function currentAsset() {
    var v = textVal('cap-asset');
    return (typeof Calc !== 'undefined' && Calc.CAPITAL_ASSETS && Calc.CAPITAL_ASSETS[v]) ? v : 'house';
  }

  function collectInput() {
    return {
      assetType: currentAsset(),
      acquirePrice: val('cap-acq'),
      salePrice: val('cap-sale'),
      expense: val('cap-exp'),
      holdYears: val('cap-hold-y'),
      holdMonths: val('cap-hold-m'),
      liveYears: val('cap-live-y'),
      liveMonths: val('cap-live-m'),
      houseCount: textVal('cap-house') || '1',
      acquireAdjusted: checked('cap-acq-adj-yes'),
      saleAdjusted: checked('cap-sale-adj-yes')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    var i = collectInput();
    return {
      asset: i.assetType,
      acq: i.acquirePrice,
      sale: i.salePrice,
      exp: i.expense,
      holdY: i.holdYears,
      holdM: i.holdMonths,
      liveY: i.liveYears,
      liveM: i.liveMonths,
      houses: i.houseCount,
      acqAdj: i.acquireAdjusted ? '1' : '0',
      saleAdj: i.saleAdjusted ? '1' : '0'
    };
  }

  function checkRadio(id) {
    var el = $(id);
    if (el) { el.checked = true; return true; }
    return false;
  }

  function setMoney(id, raw) {
    var el = $(id);
    if (!el || raw === undefined || raw === null || String(raw).trim() === '') return false;
    var n = UI.parse(raw);
    if (!isFinite(n) || n < 0) return false;
    el.value = UI.won(n);
    return true;
  }

  function setPlainNumber(id, raw) {
    var el = $(id);
    if (!el || raw === undefined || raw === null || String(raw).trim() === '') return false;
    var n = UI.parse(raw);
    if (!isFinite(n) || n < 0) return false;
    el.value = String(Math.floor(n));
    return true;
  }

  function applyParams(q) {
    var applied = false;
    if (q.asset != null && $('cap-asset') && Calc.CAPITAL_ASSETS[q.asset]) {
      $('cap-asset').value = q.asset;
      applied = true;
    }
    if (setMoney('cap-acq', q.acq)) applied = true;
    if (setMoney('cap-sale', q.sale)) applied = true;
    if (setMoney('cap-exp', q.exp)) applied = true;
    if (setPlainNumber('cap-hold-y', q.holdY)) applied = true;
    if (setPlainNumber('cap-hold-m', q.holdM)) applied = true;
    if (setPlainNumber('cap-live-y', q.liveY)) applied = true;
    if (setPlainNumber('cap-live-m', q.liveM)) applied = true;
    if (q.houses != null && $('cap-house')) {
      var h = String(q.houses);
      if (h === '1' || h === '2' || h === '3') {
        $('cap-house').value = h;
        applied = true;
      }
    }
    if (q.acqAdj === '1' && checkRadio('cap-acq-adj-yes')) applied = true;
    if (q.acqAdj === '0' && checkRadio('cap-acq-adj-no')) applied = true;
    if (q.saleAdj === '1' && checkRadio('cap-sale-adj-yes')) applied = true;
    if (q.saleAdj === '0' && checkRadio('cap-sale-adj-no')) applied = true;
    return applied;
  }

  function recoValues() {
    var input = collectInput();
    var r = lastResult || {};
    return {
      acq: input.acquirePrice,
      sale: input.salePrice,
      gain: r.gain || 0,
      taxableGain: r.taxableGain || 0
    };
  }

  /* ---------- 표시 도우미 ---------- */
  function periodText(totalMonths) {
    var m = Math.max(0, Math.round(totalMonths || 0));
    var y = Math.floor(m / 12);
    var rest = m % 12;
    if (m === 0) return '0년';
    if (y > 0 && rest > 0) return y + '년 ' + rest + '개월';
    if (y > 0) return y + '년';
    return rest + '개월';
  }

  function houseCountText(r) {
    if (r.assetType !== 'house') return '';
    if (r.houseCount === 1) return '1세대 1주택';
    if (r.houseCount === 2) return '2주택';
    return '3주택 이상';
  }

  function condText(r) {
    if (!r.valid) return '취득가액·양도가액을 입력하세요';
    var parts = [];
    parts.push(r.assetLabel + (r.assetType === 'house' ? ' · ' + houseCountText(r) : ''));
    parts.push(periodText(r.holdTotalMonths) + ' 보유');
    if (r.assetType === 'house' && r.liveTotalMonths > 0) parts.push(periodText(r.liveTotalMonths) + ' 거주');
    if (r.fullExempt) parts.push('비과세');
    else if (r.exemptEligible && r.highPrice) parts.push('고가주택 안분 ' + UI.pct(r.taxableRatioPct, 2));
    if (r.surcharge) parts.push('다주택 중과 +' + r.surchargePct + '%p');
    else if (r.method === 'short') parts.push((r.assetType === 'presale' ? '분양권 ' : '단기양도 ') + r.appliedRatePct + '%');
    return parts.join(' · ');
  }

  function lthdNote(r) {
    if (r.fullExempt) return '1세대 1주택 비과세';
    if (r.lthd.excluded) return '조정대상지역 다주택 중과 대상 · 배제';
    if (r.lthd.ratePct > 0) return r.lthd.reason + ' = ' + r.lthdRatePct + '%';
    return r.lthd.reason || '공제 없음';
  }

  function rateNote(r) {
    if (r.method === 'exempt') return '1세대 1주택 · 양도가액 12억 원 이하 비과세';
    if (r.taxBase <= 0) return '과세표준이 없어 세금이 0원입니다';
    if (r.method === 'short') {
      if (r.assetType === 'presale') {
        return '분양권 단일세율 · 보유 ' + (r.holdTotalMonths < 12 ? '1년 미만' : '1년 이상 60% 고정');
      }
      return '단기양도세율 · 보유 ' + (r.holdTotalMonths < 12 ? '1년 미만 70%' : '1년 이상 2년 미만 60%');
    }
    if (r.method === 'surcharge') {
      return '기본세율 ' + UI.pct(r.baseRatePct, 0) + ' + 다주택 중과 ' + r.addPct + '%p · 누진공제 ' +
        UI.won(r.progressiveDeduction) + '원';
    }
    return '기본세율 ' + UI.pct(r.appliedRatePct, 0) +
      (r.progressiveDeduction > 0 ? ' · 누진공제 ' + UI.won(r.progressiveDeduction) + '원' : ' · 누진공제 없음');
  }

  /* ---------- 상세표 ---------- */
  function rowHtml(row, highlight) {
    return '<tr' + (highlight ? ' class="is-highlight"' : '') + '><td>' + UI.escape(row[0]) + '</td><td>' +
      row[1] + '</td><td class="muted-nowrap note-col">' + UI.escape(row[2]) + '</td></tr>';
  }

  function renderDetail(r) {
    var body = $('cap-body');
    if (!body) return;
    if (!r.valid) {
      body.innerHTML = '<tr><td colspan="3" class="muted-nowrap">취득가액과 양도가액을 입력하면 계산 내역이 표시됩니다.</td></tr>';
      return;
    }

    var rows = [];
    rows.push(['양도가액', UI.won(r.salePrice) + '원', '양도일 실지거래가액']);
    rows.push(['취득가액', '− ' + UI.won(r.acquirePrice) + '원', '취득일 실지거래가액']);
    rows.push(['필요경비', r.expense > 0 ? '− ' + UI.won(r.expense) + '원' : '0원',
      '취득세·중개보수·자본적 지출 등']);
    rows.push(['양도차익', UI.won(r.gain) + '원', '양도가액 − 취득가액 − 필요경비']);

    if (r.fullExempt) {
      rows.push(['1세대 1주택 비과세', '비과세',
        '보유 2년 이상 · 거주 요건 충족 · 양도가액 12억 원 이하']);
    } else if (r.exemptEligible && r.highPrice) {
      rows.push(['과세대상 양도차익', UI.won(r.taxableGain) + '원',
        '양도차익 × (양도가액 − 12억 원) ÷ 양도가액 = ' + UI.pct(r.taxableRatioPct, 2)]);
    } else if (r.isOneHouse) {
      rows.push(['과세대상 양도차익', UI.won(r.taxableGain) + '원', '비과세 요건 미충족 · 양도차익 전액 과세']);
    }

    rows.push(['장기보유특별공제', r.lthdAmount > 0 ? '− ' + UI.won(r.lthdAmount) + '원' : '0원', lthdNote(r)]);
    rows.push(['양도소득금액', UI.won(r.taxableIncome) + '원', '과세대상 양도차익 − 장기보유특별공제']);
    rows.push(['양도소득 기본공제', r.basicDeduction > 0 ? '− ' + UI.won(r.basicDeduction) + '원' : '0원', '연 250만 원']);
    rows.push(['과세표준', UI.won(r.taxBase) + '원', '양도소득금액 − 기본공제']);

    var rateValue;
    if (r.method === 'exempt' || r.taxBase <= 0) rateValue = '—';
    else rateValue = UI.pct(r.appliedRatePct, 0);
    rows.push(['적용세율', rateValue, rateNote(r)]);

    var taxNote;
    if (r.incomeTax <= 0) taxNote = '과세 대상 없음';
    else if (r.method === 'short') taxNote = '과세표준 × ' + UI.pct(r.appliedRatePct, 0);
    else taxNote = '과세표준 × ' + UI.pct(r.appliedRatePct, 0) +
      (r.progressiveDeduction > 0 ? ' − 누진공제 ' + UI.won(r.progressiveDeduction) + '원' : '');
    rows.push(['산출세액 (양도소득세)', UI.won(r.incomeTax) + '원', taxNote]);
    rows.push(['지방소득세', UI.won(r.localTax) + '원', '양도소득세의 10%']);

    var html = rows.map(function (row) { return rowHtml(row, false); }).join('') +
      rowHtml(['총 납부세액', UI.won(r.totalTax) + '원',
        '양도소득세 + 지방소득세 · 양도차익의 ' + UI.pct(r.effectiveRatePct, 2)], true) +
      rowHtml(['세후 양도차익', UI.won(r.netGain) + '원', '양도차익 − 총 납부세액'], true);
    body.innerHTML = html;
  }

  /* ---------- 화면 렌더 ---------- */
  function render() {
    var asset = currentAsset();
    var housePanel = $('cap-house-panel');
    if (housePanel) housePanel.hidden = asset !== 'house';
    var liveField = $('cap-live-field');
    if (liveField) liveField.hidden = asset !== 'house';

    var r = Calc.capitalGainTax(collectInput());
    lastResult = r;

    UI.text('out-cond', condText(r));

    if (!r.valid) {
      UI.text('out-hero-label', '세후 양도차익');
      UI.text('out-hero', '—');
      UI.text('out-hero-sub', '취득가액과 양도가액을 입력하면 양도소득세와 세후 양도차익을 계산합니다.');
      UI.text('out-tax-total', '—');
      UI.text('out-tax-total-sub', '양도소득세 + 지방소득세');
      UI.text('out-taxbase', '—');
      UI.text('out-taxbase-sub', '양도소득금액 − 기본공제 250만 원');
      UI.text('out-lthd', '—');
      UI.text('out-lthd-sub', '보유·거주 기간에 따라 공제율이 달라집니다');
      UI.text('out-rate', '—');
      UI.text('out-rate-sub', '기본세율 6~45% 또는 단기·중과세율');
      UI.text('out-rule', '취득가액과 양도가액을 입력하면 1세대 1주택 비과세와 다주택 중과, 장기보유특별공제를 반영해 양도소득세를 계산합니다.');
    } else {
      UI.text('out-hero-label', '세후 양도차익');
      UI.text('out-hero', UI.won(r.netGain) + '원');
      UI.text('out-hero-sub', '양도차익 ' + UI.won(r.gain) + '원 − 양도소득세 ' +
        UI.won(r.incomeTax) + '원 − 지방소득세 ' + UI.won(r.localTax) + '원');

      UI.text('out-tax-total', UI.won(r.totalTax) + '원');
      UI.text('out-tax-total-sub', '양도소득세 ' + UI.won(r.incomeTax) + '원 + 지방소득세 ' + UI.won(r.localTax) + '원');

      UI.text('out-taxbase', UI.won(r.taxBase) + '원');
      UI.text('out-taxbase-sub', '양도소득금액 ' + UI.won(r.taxableIncome) + '원 − 기본공제 ' + UI.won(r.basicDeduction) + '원');

      UI.text('out-lthd', r.lthdAmount > 0 ? UI.won(r.lthdAmount) + '원' : (r.fullExempt ? '비과세' : '0원'));
      UI.text('out-lthd-sub', lthdNote(r));

      UI.text('out-rate', r.method === 'exempt' || r.taxBase <= 0 ? '—' : UI.pct(r.appliedRatePct, 0));
      UI.text('out-rate-sub', rateNote(r));

      var rule;
      if (r.fullExempt) {
        rule = '양도가액 ' + UI.won(r.salePrice) + '원은 12억 원 이하이고 1세대 1주택 비과세 요건' +
          '(보유 2년 이상' + (r.acquireAdjusted ? ' · 취득 당시 조정대상지역 거주 2년 이상' : '') +
          ')을 충족해 양도소득세는 0원입니다. 세후 양도차익은 ' + UI.won(r.netGain) + '원입니다.';
      } else {
        rule = '양도가액 ' + UI.won(r.salePrice) + '원에서 취득가액 ' + UI.won(r.acquirePrice) + '원과 필요경비 ' +
          UI.won(r.expense) + '원을 빼면 양도차익은 ' + UI.won(r.gain) + '원입니다. ';
        if (r.exemptEligible && r.highPrice) {
          rule += '양도가액이 12억 원을 넘는 고가주택이라 (양도가액 − 12억 원) ÷ 양도가액 = ' + UI.pct(r.taxableRatioPct, 2) +
            '를 곱한 ' + UI.won(r.taxableGain) + '원만 과세하고, ';
        } else if (r.isOneHouse) {
          rule += '1세대 1주택 비과세 요건을 충족하지 못해 양도차익 전액이 과세되며, ';
        }
        rule += '장기보유특별공제 ' + UI.won(r.lthdAmount) + '원(' + lthdNote(r) + ')을 빼면 양도소득금액은 ' +
          UI.won(r.taxableIncome) + '원, 기본공제 250만 원을 빼면 과세표준은 ' + UI.won(r.taxBase) + '원입니다. ';
        if (r.taxBase > 0) {
          rule += rateNote(r) + '을 적용한 양도소득세 ' + UI.won(r.incomeTax) + '원에 지방소득세 ' +
            UI.won(r.localTax) + '원을 더하면 총 납부세액은 ' + UI.won(r.totalTax) + '원이고, 세후 양도차익은 ' +
            UI.won(r.netGain) + '원입니다.';
        } else {
          rule += '과세표준이 없어 양도소득세는 0원입니다.';
        }
      }
      UI.text('out-rule', rule);
    }

    /* 경고·안내 */
    var box = $('cap-warning');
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

    renderDetail(r);

    /* 요약 문장 */
    var summaryText;
    if (!r.valid) {
      summaryText = '취득가액과 양도가액을 입력하면 1세대 1주택 비과세와 다주택 중과, 장기보유특별공제를 반영해 양도소득세와 세후 양도차익을 계산합니다. 결과는 2026년 12월 기준 참고값입니다.';
      lastSummary = '';
      lastCard = null;
    } else if (r.fullExempt) {
      summaryText = '양도가액 ' + UI.won(r.salePrice) + '원, ' + r.assetLabel + ' · ' + houseCountText(r) +
        ' · 보유 ' + periodText(r.holdTotalMonths) + (r.assetType === 'house' ? ' · 거주 ' + periodText(r.liveTotalMonths) : '') +
        ' 기준으로 1세대 1주택 비과세 요건을 충족해 양도소득세는 0원이고, 세후 양도차익은 ' +
        UI.won(r.netGain) + '원입니다. 2026년 12월 기준 소득세법으로 계산한 참고값입니다.';

      lastSummary =
        '[세후지갑 양도소득세 계산기]\n' +
        '조건: ' + r.assetLabel + ' · ' + houseCountText(r) +
        ' · 보유 ' + periodText(r.holdTotalMonths) +
        ' · 거주 ' + periodText(r.liveTotalMonths) +
        (r.acquireAdjusted ? ' · 취득 당시 조정대상지역' : '') + '\n' +
        '· 양도가액: ' + UI.won(r.salePrice) + '원\n' +
        '· 취득가액: ' + UI.won(r.acquirePrice) + '원 · 필요경비: ' + UI.won(r.expense) + '원\n' +
        '· 양도차익: ' + UI.won(r.gain) + '원\n' +
        '· 1세대 1주택 비과세: 양도소득세 0원 (양도가액 12억 원 이하)\n' +
        '· 세후 양도차익: ' + UI.won(r.netGain) + '원';

      lastCard = {
        title: '양도소득세',
        subtitle: r.assetLabel + ' · ' + houseCountText(r) +
          ' · 보유 ' + periodText(r.holdTotalMonths) +
          ' · 거주 ' + periodText(r.liveTotalMonths) +
          ' · 양도 ' + UI.shortWon(r.salePrice),
        headline: {
          label: '세후 양도차익',
          value: UI.won(r.netGain) + '원',
          sub: '1세대 1주택 비과세 · 양도소득세 0원'
        },
        rows: [
          { label: '양도차익', value: UI.won(r.gain) + '원' },
          { label: '1세대 1주택 비과세', value: '비과세' },
          { label: '과세표준', value: '0원' },
          { label: '양도소득세', value: '0원' },
          { label: '지방소득세', value: '0원' },
          { label: '세후 양도차익', value: UI.won(r.netGain) + '원' }
        ],
        notes: [
          '2026년 12월 기준 소득세법(시행 2026. 7. 1.)으로 계산한 참고용 추정치입니다.',
          '1세대 1주택 비과세: 보유 2년 이상(취득 당시 조정대상지역은 거주 2년 이상)·양도가액 12억 원 이하.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      summaryText = r.assetLabel + (r.assetType === 'house' ? ' · ' + houseCountText(r) : '') +
        ' · 보유 ' + periodText(r.holdTotalMonths) +
        (r.assetType === 'house' ? ' · 거주 ' + periodText(r.liveTotalMonths) : '') +
        ' · 양도가액 ' + UI.won(r.salePrice) + '원 · 취득가액 ' + UI.won(r.acquirePrice) + '원 · 필요경비 ' +
        UI.won(r.expense) + '원 기준으로 양도차익 ' + UI.won(r.gain) + '원' +
        (r.exemptEligible && r.highPrice ? '(고가주택 안분 ' + UI.pct(r.taxableRatioPct, 2) + ' → 과세대상 ' + UI.won(r.taxableGain) + '원)' : '') +
        ', 장기보유특별공제 ' + UI.won(r.lthdAmount) + '원, 과세표준 ' + UI.won(r.taxBase) + '원에 ' +
        (r.taxBase > 0 ? rateNote(r) + '을 적용해 ' : '') +
        '양도소득세 ' + UI.won(r.incomeTax) + '원과 지방소득세 ' + UI.won(r.localTax) + '원, 총 납부세액 ' +
        UI.won(r.totalTax) + '원이 나오며 세후 양도차익은 ' + UI.won(r.netGain) + '원입니다. 2026년 12월 기준 소득세법으로 계산한 참고값입니다.';

      lastSummary =
        '[세후지갑 양도소득세 계산기]\n' +
        '조건: ' + r.assetLabel + (r.assetType === 'house' ? ' · ' + houseCountText(r) : '') +
        ' · 보유 ' + periodText(r.holdTotalMonths) +
        (r.assetType === 'house' ? ' · 거주 ' + periodText(r.liveTotalMonths) : '') +
        (r.assetType === 'house' ? (r.acquireAdjusted ? ' · 취득 당시 조정대상지역' : '') : '') +
        (r.assetType === 'house' ? (r.saleAdjusted ? ' · 양도 당시 조정대상지역' : '') : '') + '\n' +
        '· 양도가액: ' + UI.won(r.salePrice) + '원\n' +
        '· 취득가액: ' + UI.won(r.acquirePrice) + '원 · 필요경비: ' + UI.won(r.expense) + '원\n' +
        '· 양도차익: ' + UI.won(r.gain) + '원\n' +
        (r.exemptEligible && r.highPrice ? '· 과세대상 양도차익: ' + UI.won(r.taxableGain) + '원 (12억 원 초과 비율 ' + UI.pct(r.taxableRatioPct, 2) + ')\n' : '') +
        '· 장기보유특별공제: ' + UI.won(r.lthdAmount) + '원 (' + lthdNote(r) + ')\n' +
        '· 양도소득금액: ' + UI.won(r.taxableIncome) + '원\n' +
        '· 양도소득 기본공제: ' + UI.won(r.basicDeduction) + '원\n' +
        '· 과세표준: ' + UI.won(r.taxBase) + '원\n' +
        '· 적용세율: ' + (r.taxBase > 0 && r.method !== 'exempt' ? UI.pct(r.appliedRatePct, 0) + ' (' + rateNote(r) + ')' : '비과세') + '\n' +
        '· 산출세액(양도소득세): ' + UI.won(r.incomeTax) + '원\n' +
        '· 지방소득세: ' + UI.won(r.localTax) + '원\n' +
        '· 총 납부세액: ' + UI.won(r.totalTax) + '원\n' +
        '· 세후 양도차익: ' + UI.won(r.netGain) + '원';

      lastCard = {
        title: '양도소득세',
        subtitle: r.assetLabel + (r.assetType === 'house' ? ' · ' + houseCountText(r) : '') +
          ' · 보유 ' + periodText(r.holdTotalMonths) +
          (r.assetType === 'house' ? ' · 거주 ' + periodText(r.liveTotalMonths) : '') +
          ' · 양도 ' + UI.shortWon(r.salePrice),
        headline: {
          label: '세후 양도차익',
          value: UI.won(r.netGain) + '원',
          sub: '양도차익 ' + UI.won(r.gain) + '원 · 총 납부세액 ' + UI.won(r.totalTax) + '원'
        },
        rows: [
          { label: '양도차익', value: UI.won(r.gain) + '원' },
          { label: '장기보유특별공제', value: r.lthdAmount > 0 ? '− ' + UI.won(r.lthdAmount) + '원' : (r.lthd.excluded ? '배제 (중과)' : '0원') },
          { label: '과세표준', value: UI.won(r.taxBase) + '원' },
          { label: '양도소득세', value: UI.won(r.incomeTax) + '원' },
          { label: '지방소득세', value: UI.won(r.localTax) + '원' },
          { label: '세후 양도차익', value: UI.won(r.netGain) + '원' }
        ],
        notes: [
          '2026년 12월 기준 소득세법(시행 2026. 7. 1.)으로 계산한 참고용 추정치입니다.',
          '1세대 1주택 비과세·고가주택 안분·다주택 중과·장기보유특별공제를 반영했습니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    }

    UI.text('cap-summary', summaryText);

    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('cap-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    UI.bindNumberInput($('cap-acq'), render);
    UI.bindNumberInput($('cap-sale'), render);
    UI.bindNumberInput($('cap-exp'), render);
    UI.bindNumberInput($('cap-hold-y'), render);
    UI.bindNumberInput($('cap-hold-m'), render);
    UI.bindNumberInput($('cap-live-y'), render);
    UI.bindNumberInput($('cap-live-m'), render);

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'capital.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-capital-' + SHARE.stamp() + '.png'; },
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
