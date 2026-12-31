/* =========================================================
   부동산 중개수수료·취득세·등기비용 통합 계산 (real-estate-fee.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.realEstateFeeCalc 하나로만 합니다.
   중개보수(상한) + 취득세·지방교육세·농특세 + 국민주택채권·인지세·법무사 참고 비용.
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

  var DEAL_LABEL = { sale: '매매', presale: '분양권', jeonse: '전세', monthly: '월세' };
  var PROP_LABEL = { house: '주택', officetel: '오피스텔', commercial: '상가' };

  function currentDeal() {
    var ids = ['rf-deal-presale', 'rf-deal-jeonse', 'rf-deal-monthly'];
    for (var i = 0; i < ids.length; i++) if (isChecked(ids[i])) return ids[i].replace('rf-deal-', '');
    return 'sale';
  }
  function currentProp() {
    if (isChecked('rf-prop-officetel')) return 'officetel';
    if (isChecked('rf-prop-commercial')) return 'commercial';
    return 'house';
  }
  function currentVat() { return isChecked('rf-vat-simple') ? 'simple' : 'general'; }
  function areaOver85() { return isChecked('rf-area-over'); }

  /* ---------- 입력 읽기 ---------- */
  function readInput() {
    return {
      dealType: currentDeal(),
      propertyType: currentProp(),
      region: selected('rf-region'),
      adjust: isChecked('rf-adjust'),
      houseCount: val('rf-housecount'),
      firstTime: isChecked('rf-first'),
      under40: isChecked('rf-under40'),
      areaOver85: areaOver85(),
      small60: isChecked('rf-small60'),
      price: val('rf-price'),
      deposit: val('rf-deposit'),
      monthlyRent: val('rf-rent'),
      announcedPrice: val('rf-announced'),
      vatKey: currentVat(),
      bondDiscountPct: val('rf-bondrate')
    };
  }

  function contextParams() {
    return {
      deal: currentDeal(),
      prop: currentProp(),
      region: selected('rf-region'),
      adjust: isChecked('rf-adjust') ? '1' : '0',
      houses: String(Math.round(val('rf-housecount'))),
      first: isChecked('rf-first') ? '1' : '0',
      u40: isChecked('rf-under40') ? '1' : '0',
      area: areaOver85() ? 'over' : 'under',
      small60: isChecked('rf-small60') ? '1' : '0',
      price: String(val('rf-price')),
      deposit: String(val('rf-deposit')),
      rent: String(val('rf-rent')),
      announced: String(val('rf-announced')),
      vat: currentVat(),
      bondrate: String(val('rf-bondrate'))
    };
  }

  function setRadio(id) { var el = $(id); if (el) el.checked = true; }

  function applyParams(q) {
    var applied = false;
    if (['sale', 'presale', 'jeonse', 'monthly'].indexOf(q.deal) >= 0) {
      setRadio('rf-deal-' + q.deal); applied = true;
    }
    if (['house', 'officetel', 'commercial'].indexOf(q.prop) >= 0) {
      setRadio('rf-prop-' + q.prop); applied = true;
    }
    if (['seoul', 'incheon', 'gyeonggi', 'metro', 'other', 'pop'].indexOf(q.region) >= 0) {
      $('rf-region').value = q.region; applied = true;
    }
    if (q.adjust != null && q.adjust !== '') {
      $('rf-adjust').checked = !(String(q.adjust) === '0' || q.adjust === 'no' || q.adjust === 'false');
      applied = true;
    }
    if (q.houses != null && q.houses !== '') {
      var h = String(Math.round(UI.parse(q.houses)));
      if (['1', '2', '3', '4'].indexOf(h) >= 0) { $('rf-housecount').value = h; applied = true; }
    }
    if (q.first != null && q.first !== '') {
      $('rf-first').checked = !(String(q.first) === '0' || q.first === 'no' || q.first === 'false');
      applied = true;
    }
    if (q.u40 != null && q.u40 !== '') {
      $('rf-under40').checked = !(String(q.u40) === '0' || q.u40 === 'no' || q.u40 === 'false');
      applied = true;
    }
    if (q.area === 'under' || q.area === 'over') {
      setRadio(q.area === 'over' ? 'rf-area-over' : 'rf-area-under'); applied = true;
    }
    if (q.small60 != null && q.small60 !== '') {
      $('rf-small60').checked = !(String(q.small60) === '0' || q.small60 === 'no' || q.small60 === 'false');
      applied = true;
    }
    if (q.price != null && q.price !== '') { var p = UI.parse(q.price); if (p > 0) { $('rf-price').value = UI.won(p); applied = true; } }
    if (q.deposit != null && q.deposit !== '') { var d = UI.parse(q.deposit); if (d >= 0) { $('rf-deposit').value = UI.won(d); applied = true; } }
    if (q.rent != null && q.rent !== '') { var r = UI.parse(q.rent); if (r >= 0) { $('rf-rent').value = UI.won(r); applied = true; } }
    if (q.announced != null && q.announced !== '') { var a = UI.parse(q.announced); if (a >= 0) { $('rf-announced').value = UI.won(a); applied = true; } }
    if (q.vat === 'general' || q.vat === 'simple') {
      setRadio(q.vat === 'simple' ? 'rf-vat-simple' : 'rf-vat-general'); applied = true;
    }
    if (q.bondrate != null && q.bondrate !== '') {
      var b = UI.parse(q.bondrate);
      if (b >= 0) { $('rf-bondrate').value = String(b); applied = true; }
    }
    syncFields();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) out.price = lastInput.price;
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }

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

  function syncFields() {
    var deal = currentDeal();
    var prop = currentProp();
    var isSale = deal === 'sale' || deal === 'presale';
    var isRent = !isSale;

    var priceField = $('rf-price-field');
    var depField = $('rf-deposit-field');
    var rentField = $('rf-rent-field');
    if (priceField) priceField.hidden = !isSale;
    if (depField) depField.hidden = !isRent;
    if (rentField) rentField.hidden = deal !== 'monthly';

    var adjustField = $('rf-adjust-field');
    var firstField = $('rf-first-field');
    var areaField = $('rf-area-field');
    if (adjustField) adjustField.hidden = !(isSale && prop === 'house');
    if (firstField) firstField.hidden = !(isSale && (prop === 'house' || prop === 'officetel'));
    if (areaField) areaField.hidden = prop === 'commercial';

    var priceLabel = $('rf-price-label');
    var priceHint = $('rf-price-hint');
    if (priceLabel) priceLabel.textContent = deal === 'presale' ? '분양가 (또는 전매 거래금액)' : '거래금액 (매매가)';
    if (priceHint) {
      priceHint.textContent = deal === 'presale'
        ? '분양권 자체에는 취득세가 없고 준공 후 잔금(취득일)에 분양가 기준으로 주택 취득세를 냅니다. 중개보수는 전매 거래금액 기준 상한입니다.'
        : '매매가는 취득세 과세표준과 중개보수 기준 거래금액이 됩니다.';
    }
    var propHint = $('rf-prop-hint');
    if (propHint) {
      propHint.textContent = prop === 'house'
        ? '주택은 취득세 1~3%(다주택 중과 8%·12%), 중개보수는 주택 상한요율표를 적용합니다.'
        : (prop === 'officetel'
          ? '오피스텔은 취득세 4.6% 고정, 중개보수는 85㎡ 이하 주거용이면 매매 0.5%·임대차 0.4% 상한입니다. 2027.1.1. 이후 취득분부터 생애최초 감면(국회 통과·공포 전, 2026-12-31 18시 기준) 대상입니다.'
          : '상가는 취득세 4.6% 고정, 중개보수는 거래금액의 0.9% 이내 협의입니다.');
    }
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    var c = lastInput;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = DEAL_LABEL[r.dealType] + ' · ' + PROP_LABEL[r.propertyType] +
      ' · ' + (r.dealType === 'monthly' ? '보증금 ' + wonText(c.deposit) + ' · 월세 ' + wonText(c.monthlyRent)
        : (r.dealType === 'jeonse' ? '보증금 ' + wonText(c.deposit) : '거래금액 ' + wonText(c.price))) +
      (r.dealType === 'sale' || r.dealType === 'presale'
        ? ' · ' + (r.adjust ? '조정대상지역 ' : '') + r.houseCount + '주택' + (r.firstTime ? ' · 생애최초' : '') +
          ' · ' + (r.areaOver85 ? '85㎡ 초과' : '85㎡ 이하')
        : '') + ' · 중개사 ' + (r.broker.vatKey === 'simple' ? '간이과세' : '일반과세');

    lastSummary =
      '[세후지갑 부동산 복비·취득세·등기비용]\n' +
      '조건: ' + cond + '\n' +
      '· 중개보수 상한: ' + wonText(r.broker.fee) + ' + VAT ' + wonText(r.broker.vat) + ' = ' + wonText(r.broker.total) +
      ' (거래금액 ' + wonText(r.broker.dealAmount) + ' × ' + r.broker.ratePct + '%)\n' +
      '· 취득세·지방교육세·농특세: ' + (r.acq.applicable ? wonText(r.acq.total) : '해당 없음') + '\n' +
      '· 등기 참고비용(채권 할인·인지세·법무사): ' + (r.reg.applicable ? wonText(r.reg.total) : '해당 없음') + '\n' +
      '· 총 부대비용: ' + wonText(r.totalFees) + '\n' +
      '· 거래금액 포함 총 필요 현금: ' + wonText(r.totalCash);

    lastCard = {
      title: '부동산 복비·취득세·등기비용',
      subtitle: cond + ' · 2026년 기준',
      headline: {
        label: '총 부대비용 (중개보수 + 취득세 + 등기 참고)',
        value: wonText(r.totalFees),
        sub: '중개보수 ' + wonText(r.broker.total) + ' · 취득세 ' + (r.acq.applicable ? wonText(r.acq.total) : '없음') + ' · 등기 ' + (r.reg.applicable ? wonText(r.reg.total) : '없음')
      },
      rows: [
        { label: '법정 상한 중개보수 (공급가액)', value: wonText(r.broker.fee) + ' (' + r.broker.ratePct + '%)' },
        { label: '중개보수 부가세', value: wonText(r.broker.vat) + ' (' + r.broker.vatRatePct + '%)' },
        { label: '취득세·지방교육세·농특세', value: r.acq.applicable ? wonText(r.acq.total) : '해당 없음' },
        { label: '등기 참고비용', value: r.reg.applicable ? wonText(r.reg.total) : '해당 없음' },
        { label: '총 부대비용', value: wonText(r.totalFees) },
        { label: '거래금액 포함 총 필요 현금', value: wonText(r.totalCash) }
      ],
      notes: [
        '2026년 8월 28일 시행 공인중개사법 시행규칙·지방세법·주택도시기금법 시행령·법무사 보수기준(2026.8.20)으로 계산한 참고용 추정치입니다.',
        '중개보수는 상한요율 이내 협의 금액이고, 국민주택채권 할인율·실제 취득세는 등기 당일 고시와 위택스 고지로 확인하세요.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 렌더 ---------- */
  function render() {
    var input = readInput();
    var r = Calc.realEstateFeeCalc(input);
    last = r;
    lastInput = input;

    var dealLabel = DEAL_LABEL[r.dealType];
    var propLabel = PROP_LABEL[r.propertyType];
    UI.text('out-rf-label', dealLabel + ' · ' + propLabel + (r.dealType === 'monthly' ? ' (월세 환산)' : ''));

    if (!r.valid) {
      UI.text('out-rf-hero', '—');
      UI.text('out-rf-badge', '—');
      UI.text('out-rf-sub', '거래금액을 입력하면 중개보수·취득세·등기비용을 계산합니다.');
      ['out-rf-broker', 'out-rf-fee', 'out-rf-vat', 'out-rf-acq', 'out-rf-reg', 'out-rf-cash'].forEach(function (id) { UI.text(id, '—'); });
      UI.text('rf-note', '거래 유형과 거래금액을 입력하면 법정 상한 중개보수, 취득세, 등기 참고 비용을 합산합니다.');
      UI.html('rf-broker-body', '');
      UI.html('rf-tax-body', '');
      UI.html('rf-reg-body', '');
      UI.text('rf-broker-note', '');
      UI.text('rf-tax-note', '');
      UI.text('rf-reg-note', '');
      listWarnings('rf-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-rf-hero', wonText(r.totalFees));
    UI.text('out-rf-badge', r.dealType === 'monthly' || r.dealType === 'jeonse' ? '취득세 없음' : (r.acq.relief > 0 ? '생애최초 감면 반영' : ''));
    var baseLabel = r.dealType === 'sale' || r.dealType === 'presale' ? '거래금액 ' : '보증금 ';
    var baseAmt = r.dealType === 'sale' || r.dealType === 'presale' ? r.price : r.deposit;
    UI.text('out-rf-sub', baseLabel + wonText(baseAmt) + ' + 부대비용 ' + wonText(r.totalFees) + ' = 총 ' + wonText(r.totalCash));
    UI.text('out-rf-broker', wonText(r.broker.total));
    UI.text('out-rf-fee', wonText(r.broker.fee));
    UI.text('out-rf-vat', wonText(r.broker.vat));
    UI.text('out-rf-acq', r.acq.applicable ? wonText(r.acq.total) : '0원 (해당 없음)');
    UI.text('out-rf-reg', r.reg.applicable ? wonText(r.reg.total) : '0원 (해당 없음)');
    UI.text('out-rf-cash', wonText(r.totalCash));

    var noteParts = [];
    noteParts.push('거래금액 ' + wonText(r.broker.dealAmount) + ' 기준 법정 상한 중개보수는 ' + wonText(r.broker.fee) +
      '(상한요율 ' + r.broker.ratePct + '%)이고, 부가세 ' + wonText(r.broker.vat) + '를 더하면 ' + wonText(r.broker.total) + '입니다.');
    if (r.acq.applicable) noteParts.push('취득세·지방교육세·농어촌특별세 합계는 ' + wonText(r.acq.total) + '입니다.');
    else noteParts.push('전세·월세는 취득세 과세 대상이 아닙니다.');
    if (r.reg.applicable) noteParts.push('국민주택채권 할인·인지세·법무사 보수를 더한 등기 참고비용은 ' + wonText(r.reg.total) + '입니다.');
    noteParts.push('총 부대비용 ' + wonText(r.totalFees) + '을 거래금액에 더하면 ' + wonText(r.totalCash) + '이 필요합니다.');
    UI.text('rf-note', noteParts.join(' '));
    listWarnings('rf-warning', r.warnings);

    /* 중개보수 내역 */
    var brokerRows = [];
    if (r.dealType === 'monthly') {
      brokerRows.push(row('보증금', wonText(r.deposit)));
      brokerRows.push(row('월세', wonText(r.monthlyRent) + ' × ' + r.broker.factor));
      brokerRows.push(row('환산 거래금액', wonText(r.broker.dealAmount) + ' (보증금 + 월세×' + r.broker.factor + ')',
        { bold: true }));
    } else if (r.dealType === 'jeonse') {
      brokerRows.push(row('거래금액 (전세보증금)', wonText(r.broker.dealAmount)));
    } else {
      brokerRows.push(row(r.dealType === 'presale' ? '분양가·거래금액' : '거래금액 (매매가)', wonText(r.broker.dealAmount)));
    }
    brokerRows.push(row('상한요율 구간', r.broker.bandLabel + ' · ' + r.broker.ratePct + '%'));
    brokerRows.push(row('법정 상한 중개보수', wonText(r.broker.fee), { bold: true }));
    brokerRows.push(row('부가가치세 (' + (r.broker.vatKey === 'simple' ? '간이과세' : '일반과세') + ' ' + r.broker.vatRatePct + '%)', wonText(r.broker.vat)));
    brokerRows.push(row('중개보수 합계 (VAT 포함)', wonText(r.broker.total), { accent: true }));
    UI.html('rf-broker-body', brokerRows.join(''));
    UI.text('rf-broker-note', '중개보수는 상한요율 이내에서 의뢰인과 공인중개사가 협의해 정하는 상한 금액입니다. 실제 금액은 상한보다 낮을 수 있고, 시·도 조례로 요율한도가 달라질 수 있습니다.');

    /* 취득세 내역 */
    var taxRows = [];
    if (!r.acq.applicable) {
      taxRows.push(row('취득세', '해당 없음 — 전세·월세는 취득세 과세 대상이 아닙니다', { accent: true }));
      UI.text('rf-tax-note', '전세·월세 계약에는 취득세·지방교육세·농어촌특별세가 부과되지 않습니다.');
    } else {
      taxRows.push(row('과세표준 (취득가액)', wonText(r.acq.price)));
      if (r.propertyType === 'house') {
        taxRows.push(row('적용 세율', '취득세 ' + r.acq.ratePct + '% · 지방교육세 ' + UI.pct(r.acq.ratePct / 10, 2) + ' · 농특세 ' + (r.areaOver85 ? (r.acq.surcharge ? (r.acq.ratePct >= 12 ? '1.0' : '0.6') : '0.2') + '%' : '없음 (85㎡ 이하)') + ' · ' + r.acq.houseLabel));
        taxRows.push(row('취득세 (감면 전)', wonText(r.acq.acquisitionTax)));
        taxRows.push(row('생애최초 감면 (' + (r.acq.reliefLimit >= 3000000 ? '300만' : '200만') + ' 원 한도)', r.acq.relief > 0 ? '−' + wonText(r.acq.relief) : '해당 없음'));
        taxRows.push(row('취득세 (감면 후)', wonText(r.acq.taxAfterRelief), { bold: true }));
        taxRows.push(row('지방교육세', wonText(r.acq.educationTax)));
        taxRows.push(row('농어촌특별세', wonText(r.acq.ruralTax)));
      } else {
        taxRows.push(row('적용 세율', '취득세 4% + 지방교육세 0.4% + 농어촌특별세 0.2% = 4.6%'));
        taxRows.push(row('취득세 (감면 전)', wonText(r.acq.acquisitionTax)));
        if (r.propertyType === 'officetel') {
          taxRows.push(row('생애최초 감면 (' + (r.acq.reliefLimit >= 3000000 ? '300만' : '200만') + ' 원 한도)', r.acq.relief > 0 ? '−' + wonText(r.acq.relief) : '해당 없음'));
        }
        taxRows.push(row(r.propertyType === 'officetel' && r.acq.relief > 0 ? '취득세 (감면 후)' : '취득세', wonText(r.acq.taxAfterRelief), { bold: true }));
        taxRows.push(row('지방교육세', wonText(r.acq.educationTax)));
        taxRows.push(row('농어촌특별세', wonText(r.acq.ruralTax)));
      }
      taxRows.push(row('취득세·지방교육세·농특세 합계', wonText(r.acq.total), { accent: true }));
      var taxNote = r.dealType === 'presale'
        ? '분양권 자체에는 취득세가 없고 준공 후 잔금을 치르는 취득일에 분양가 기준으로 주택 취득세를 냅니다(다주택 주택 수는 분양계약일 기준). '
        : '';
      if (r.propertyType === 'house') taxNote += '지방세법 제11조·제13조의2·제151조, 농어촌특별세법 제5조, 지방세특례제한법 제36조의3 기준입니다.';
      else taxNote += '지방세법 제11조 제1항 제7호, 제151조, 농어촌특별세법 제5조 기준입니다. ' + (r.acq.notes || []).join(' ');
      UI.text('rf-tax-note', taxNote);
    }
    UI.html('rf-tax-body', taxRows.join(''));

    /* 등기 참고 비용 */
    var regRows = [];
    if (!r.reg.applicable) {
      regRows.push(row('국민주택채권·인지세·법무사 비용', '해당 없음 — 소유권 이전등기 거래가 아닙니다', { accent: true }));
      UI.text('rf-reg-note', '전세·월세는 소유권 이전등기가 아니라 국민주택채권 매입·인지세 과세 대상이 아닙니다. 전세권 설정등기는 선택이고 법무사 비용 등은 별도입니다.');
    } else {
      regRows.push(row('시가표준액 (채권 기준)', wonText(r.reg.announced) + (r.reg.announcedEstimated ? ' (매매가 × 70% 추정)' : '')));
      regRows.push(row('국민주택채권 매입률', r.reg.bond.label + ' · ' + (r.reg.bondArea === 'seoulMetro' ? '서울·광역시' : '그 밖의 지역')));
      regRows.push(row('국민주택채권 매입액', wonText(r.reg.bond.amount)));
      regRows.push(row('즉시매도 할인율', r.reg.bond.discountRatePct + '% (등기일 고시)'));
      regRows.push(row('채권 할인 부담금', wonText(r.reg.bond.discount), { bold: true }));
      regRows.push(row('인지세 (계약서 1통)', r.reg.stamp > 0 ? wonText(r.reg.stamp) : '0원 (면제)'));
      regRows.push(row('등기신청수수료 (전자신청)', wonText(r.reg.regFee)));
      regRows.push(row('법무사 기본보수', wonText(r.reg.legal.basic)));
      regRows.push(row('대지권 가산 (구분건물)', wonText(r.reg.legal.addon)));
      regRows.push(row('법무사 대행료 (거래신고·취득세·채권)', wonText(r.reg.legal.agency)));
      regRows.push(row('법무사 보수 부가가치세 10%', wonText(r.reg.legal.vat)));
      regRows.push(row('법무사 보수 합계 (VAT 포함)', wonText(r.reg.legal.total)));
      regRows.push(row('등기 참고비용 합계', wonText(r.reg.total), { accent: true }));
      UI.text('rf-reg-note', '국민주택채권 할인율은 매일 바뀌므로 등기 당일 주택도시기금 고시로 확인하세요. 법무사 보수는 2026.8.20 개정 보수기준의 기본보수·대지권 가산·대행료·부가세를 반영한 참고 금액이며 사무소와 업무 범위에 따라 달라집니다.');
    }
    UI.html('rf-reg-body', regRows.join(''));

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('rf-form')) return;

    ['rf-price', 'rf-deposit', 'rf-rent', 'rf-announced'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    UI.bindDecimalInput($('rf-bondrate'), render);

    var form = $('rf-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['rf-deal-sale', 'rf-deal-presale', 'rf-deal-jeonse', 'rf-deal-monthly',
      'rf-prop-house', 'rf-prop-officetel', 'rf-prop-commercial',
      'rf-area-under', 'rf-area-over', 'rf-vat-general', 'rf-vat-simple',
      'rf-adjust', 'rf-first', 'rf-under40', 'rf-small60'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', function () { syncFields(); render(); });
    });
    ['rf-region', 'rf-housecount'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'real-estate-fee.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-real-estate-fee-' + SHARE.stamp() + '.png'; },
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

    syncFields();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
