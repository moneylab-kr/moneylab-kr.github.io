/* =========================================================
   재산세 · 종합부동산세 보유세 (holding-tax.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.propertyTaxCalc · Calc.jongbuTaxCalc 로만 합니다.
   - 재산세: 지방세법 제111조·제111조의2, 시행령 제109조 (2026년도분 43~45%·특례세율,
     2027년은 60%·특례세율 — 제111조의2 특례는 2026-12-31 공포로 2029.12.31까지 연장) + 도시지역분 0.14% + 지방교육세 20%
   - 종합부동산세: 2026년(법률 제21224호, 공정시장가액비율 60%, 1주택 12억·그 외 9억)
     2027년(법률 제22153호, 2026.12.22. 공포, 공정시장가액비율 70%,
     1주택 거주 14억·비거주 12억, 그 외 4억 + 5억 × 거주 비중, 세액공제 800만 원 한도)
   - 재산세 공제 + 1세대 1주택 세액공제 + 농어촌특별세 20%
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function raw(id) { return $(id) ? String($(id).value == null ? '' : $(id).value).trim() : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastProperty = null;
  var lastJongbu = null;
  var lastTab = 'property';
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentTab() { return isChecked('tab-hold-jongbu') ? 'jongbu' : 'property'; }

  function propertyInput() {
    return {
      year: isChecked('hp-year-2026') ? '2026' : '2027',
      price: val('hp-price'),
      oneHouse: !isChecked('hp-onehouse-n'),
      city: !isChecked('hp-city-n')
    };
  }

  function jongbuInput() {
    return {
      year: isChecked('jb-year-2026') ? '2026' : '2027',
      price: val('jb-price'),
      household: isChecked('jb-house-three') ? 'three' : (isChecked('jb-house-two') ? 'two' : 'one'),
      resident: !isChecked('jb-resident-n'),
      sharePct: val('jb-share'),
      age: val('jb-age'),
      years: val('jb-years'),
      liveYears: val('jb-live-years'),
      actualPropertyTax: val('jb-prop-tax')
    };
  }

  function contextParams() {
    if (currentTab() === 'jongbu') {
      var j = jongbuInput();
      var propTax = raw('jb-prop-tax');
      return {
        tab: 'jongbu',
        year: j.year,
        price: String(Math.round(j.price)),
        house: j.household,
        resident: j.resident ? '1' : '0',
        share: String(Math.round(j.sharePct * 100) / 100),
        age: String(Math.round(j.age * 100) / 100),
        years: String(Math.round(j.years * 100) / 100),
        liveYears: String(Math.round(j.liveYears * 100) / 100),
        propTax: propTax === '' ? '0' : String(Math.round(UI.parse(propTax)))
      };
    }
    var p = propertyInput();
    return {
      tab: 'property',
      year: p.year,
      price: String(Math.round(p.price)),
      oneHouse: p.oneHouse ? '1' : '0',
      city: p.city ? '1' : '0'
    };
  }

  function setRadio(yesId, noId, on) {
    if ($(yesId)) $(yesId).checked = !!on;
    if ($(noId)) $(noId).checked = !on;
  }

  function applyParams(q) {
    var applied = false;
    var tab = q.tab === 'jongbu' ? 'jongbu' : (q.tab === 'property' ? 'property' : null);
    if (tab) {
      if ($('tab-hold-property')) $('tab-hold-property').checked = tab === 'property';
      if ($('tab-hold-jongbu')) $('tab-hold-jongbu').checked = tab === 'jongbu';
      applied = true;
    }
    var active = tab || currentTab();
    if (q.year === '2026' || q.year === '2027') {
      if (active === 'jongbu') {
        if ($('jb-year-2026')) $('jb-year-2026').checked = (q.year === '2026');
        if ($('jb-year-2027')) $('jb-year-2027').checked = (q.year === '2027');
      } else {
        if ($('hp-year-2026')) $('hp-year-2026').checked = (q.year === '2026');
        if ($('hp-year-2027')) $('hp-year-2027').checked = (q.year === '2027');
      }
      applied = true;
    }
    if (q.price != null && q.price !== '') {
      var price = UI.parse(q.price);
      var target = active === 'jongbu' ? $('jb-price') : $('hp-price');
      if (isFinite(price) && price > 0 && target) { target.value = UI.won(price); applied = true; }
    }
    if (q.oneHouse != null && q.oneHouse !== '') {
      var one = q.oneHouse === '1' || q.oneHouse === 'true';
      setRadio('hp-onehouse-y', 'hp-onehouse-n', one);
      applied = true;
    }
    if (q.city != null && q.city !== '') {
      var city = q.city === '1' || q.city === 'true';
      setRadio('hp-city-y', 'hp-city-n', city);
      applied = true;
    }
    if (q.house && ['one', 'two', 'three'].indexOf(String(q.house)) >= 0) {
      var h = String(q.house);
      if ($('jb-house-one')) $('jb-house-one').checked = (h === 'one');
      if ($('jb-house-two')) $('jb-house-two').checked = (h === 'two');
      if ($('jb-house-three')) $('jb-house-three').checked = (h === 'three');
      applied = true;
    }
    if (q.resident != null && q.resident !== '') {
      var res = q.resident === '1' || q.resident === 'true';
      setRadio('jb-resident-y', 'jb-resident-n', res);
      applied = true;
    }
    if (q.share != null && q.share !== '') {
      var sh = UI.parse(q.share);
      if (isFinite(sh) && $('jb-share')) { $('jb-share').value = String(Math.max(0, Math.min(100, sh))); applied = true; }
    }
    if (q.age != null && q.age !== '') {
      var ag = UI.parse(q.age);
      if (isFinite(ag) && $('jb-age')) { $('jb-age').value = String(Math.max(0, ag)); applied = true; }
    }
    if (q.years != null && q.years !== '') {
      var yr = UI.parse(q.years);
      if (isFinite(yr) && $('jb-years')) { $('jb-years').value = String(Math.max(0, yr)); applied = true; }
    }
    if (q.liveYears != null && q.liveYears !== '') {
      var ly = UI.parse(q.liveYears);
      if (isFinite(ly) && $('jb-live-years')) { $('jb-live-years').value = String(Math.max(0, ly)); applied = true; }
    }
    if (q.propTax != null && q.propTax !== '') {
      var pt = UI.parse(q.propTax);
      if (isFinite(pt) && pt >= 0 && $('jb-prop-tax')) { $('jb-prop-tax').value = pt > 0 ? UI.won(pt) : ''; applied = true; }
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (currentTab() === 'jongbu' && lastJongbu && lastJongbu.valid) out.price = String(lastJongbu.price);
    if (currentTab() === 'property' && lastProperty && lastProperty.valid) out.price = String(lastProperty.price);
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n) { return String(n) + '%'; }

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
      if (r && r.valid) {
        if (r.verdictKey === 'safe') el.classList.add('badge--safe');
        else if (r.verdictKey === 'warn') el.classList.add('badge--warn');
        else if (r.verdictKey === 'over') el.classList.add('badge--over');
      }
    }
    el.textContent = (r && r.valid) ? r.verdictLabel : '—';
  }

  function row(label, value, detail, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
  }

  /* ---------- 재산세 렌더 ---------- */
  function propertyRows(r) {
    var out = [];
    out.push(row('적용 연도', r.yearLabel, r.source));
    out.push(row('공시가격 (시가표준액)', wonText(r.price), r.oneHouse ? '1세대 1주택' : '1세대 1주택 외(다주택·법인 등)'));
    out.push(row('공정시장가액비율', pctText(r.ratioPct), r.year === '2027' ? '주택 60% (시행령 제109조, 43~45%는 2026년도분)' : (r.oneHouse ? '1세대 1주택 3억 이하 43%·6억 이하 44%·초과 45%' : '주택 60%')));
    out.push(row('과세표준', wonText(r.base), '공시가격 × ' + pctText(r.ratioPct), 'is-highlight'));
    out.push(row('재산세 본세', wonText(r.tax), r.rateLabel + ' 누진(6천만 원 이하 0.1% ~ 3억 원 초과 0.4%)' + (r.specialRate ? ' · 0.05%p 인하' : ''), 'is-highlight'));
    out.push(row('도시지역분', wonText(r.cityTax), r.city ? '과세표준 × 0.14%' : '미적용 (도시지역 아님)'));
    out.push(row('지방교육세', wonText(r.eduTax), '재산세 본세 × 20%'));
    out.push(row('연간 합계', wonText(r.total), '재산세 + 도시지역분 + 지방교육세', 'is-highlight'));
    out.push(row('7월 납부 (1기)', wonText(r.july), '주택분 1/2 · 7월 16~31일 (10원 미만 끝수 합산)'));
    out.push(row('9월 납부 (2기)', wonText(r.september), '주택분 1/2 · 9월 16~30일'));
    return out.join('');
  }

  function propertyPriceRows(r) {
    var out = [];
    for (var i = 0; i < r.priceTable.length; i++) {
      var t = r.priceTable[i];
      var cur = t.price === r.price;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + wonText(t.price) + (cur ? ' (입력)' : '') + '</td><td>' + pctText(t.ratioPct) +
        '</td><td>' + wonText(t.base) + '</td><td>' + wonText(t.tax) + '</td><td>' + wonText(t.cityTax) + '</td><td>' + wonText(t.eduTax) +
        '</td><td>' + wonText(t.total) + '</td></tr>');
    }
    return out.join('');
  }

  function propertyNote(r) {
    return r.yearLabel + ' 공시가격 ' + wonText(r.price) + (r.oneHouse ? ' 1세대 1주택' : ' 일반 주택') + ' 기준 재산세는 연 ' + wonText(r.total) +
      '이고, 7월 ' + wonText(r.july) + ' · 9월 ' + wonText(r.september) + '에 나눠 냅니다. ' +
      '과세표준은 공시가격 × ' + pctText(r.ratioPct) + ' = ' + wonText(r.base) + ', 재산세 본세는 ' + wonText(r.tax) + '(' + r.rateLabel + ')이며 도시지역분 ' +
      wonText(r.cityTax) + ' · 지방교육세 ' + wonText(r.eduTax) + '가 더해집니다.';
  }

  function renderProperty(input) {
    var r = Calc.propertyTaxCalc(input);
    lastProperty = r;
    setBadge('out-hp-verdict', r);
    if (!r.valid) {
      ['out-hp-hero', 'out-hp-hero-sub', 'out-hp-base', 'out-hp-tax', 'out-hp-city', 'out-hp-edu', 'out-hp-total',
        'out-hp-july', 'out-hp-sep', 'out-hp-ratio', 'out-hp-rate'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('hp-calc-body', '');
      UI.html('hp-price-body', '');
      UI.text('hp-note', '공시가격을 입력하면 재산세와 도시지역분·지방교육세를 계산합니다.');
      listWarnings('hp-warning', ['공시가격(시가표준액)을 0보다 크게 입력하세요.']);
      return r;
    }
    UI.text('out-hp-hero', wonText(r.total));
    UI.text('out-hp-hero-sub', r.yearLabel + ' 공시가격 ' + wonText(r.price) + ' · ' + (r.oneHouse ? '1세대 1주택' : '일반') +
      ' · 공정시장가액비율 ' + pctText(r.ratioPct) + ' → 과세표준 ' + wonText(r.base) + ' · 본세 ' + wonText(r.tax) + ' (' + r.rateLabel + ')');
    UI.text('out-hp-base', wonText(r.base));
    UI.text('out-hp-tax', wonText(r.tax));
    UI.text('out-hp-city', wonText(r.cityTax));
    UI.text('out-hp-edu', wonText(r.eduTax));
    UI.text('out-hp-total', wonText(r.total));
    UI.text('out-hp-july', wonText(r.july));
    UI.text('out-hp-sep', wonText(r.september));
    UI.text('out-hp-ratio', pctText(r.ratioPct));
    UI.text('out-hp-rate', r.specialRate ? '특례 0.05~0.35%' : '표준 0.1~0.4%');
    UI.html('hp-calc-body', propertyRows(r));
    UI.html('hp-price-body', propertyPriceRows(r));
    UI.text('hp-note', propertyNote(r));
    listWarnings('hp-warning', r.warnings);
    return r;
  }

  /* ---------- 종합부동산세 렌더 ---------- */
  function jongbuRows(r) {
    var out = [];
    out.push(row('적용 연도', r.yearLabel, r.source));
    out.push(row('보유 형태', r.householdLabel, r.one ? (r.resident ? '1세대 1주택 거주' : '1세대 1주택 비거주') : (r.year === '2027' ? '거주주택 가액 비중 ' + r.sharePct + '%' : '2주택 이하 또는 3주택 이상')));
    out.push(row('공시가격 합산', wonText(r.price), '과세기준일(매년 6월 1일) 현재 본인 명의 주택'));
    out.push(row('기본공제', wonText(r.deduction), r.one ? (r.year === '2027' ? (r.resident ? '거주 14억 원' : '비거주 12억 원') : '1세대 1주택 12억 원') : (r.year === '2027' ? '4억 원 + 5억 원 × 거주 비중' : '그 외 개인 9억 원')));
    if (r.belowThreshold) out.push(row('납세의무 기준', wonText(r.threshold) + ' 초과', '공시가격이 기준 이하라 종합부동산세 납세의무가 없습니다', 'is-highlight'));
    out.push(row('공정시장가액비율', r.ratioPct + '%', r.year === '2027' ? '2027년 개정 법정 하한 70%' : '2026년 60%'));
    out.push(row('과세표준', wonText(r.base), '(공시가격 합산 − 기본공제) × ' + r.ratioPct + '%', 'is-highlight'));
    out.push(row('산출세액', wonText(r.grossTax), r.threePlus ? '3주택 이상 세율(0.5~5.0%) 누진' : (r.year === '2027' ? '1·2주택 세율(0.5~3.5%) 누진' : '2주택 이하 세율(0.5~2.7%) 누진'), 'is-highlight'));
    out.push(row('재산세 공제', wonText(r.propertyCredit), '종부세 과표에 해당하는 재산세 표준세액' + (r.actualPropertyTax > 0 ? ' (입력 재산세 기준 보정)' : ' (추정)')));
    out.push(row('재산세 공제 후', wonText(r.afterProperty), '산출세액 − 재산세 공제'));
    out.push(row('1세대 1주택 세액공제율', r.one ? (r.creditRatePct + '%') : '—', r.one ? ('고령 공제 ' + r.ageRatePct + '% + 기간 공제 ' + r.periodRatePct + '% (80% 한도)') : '1세대 1주택만 적용'));
    out.push(row('세액공제액', wonText(r.taxCredit), r.creditLimit > 0 ? '금액 한도 연 ' + wonText(r.creditLimit) : '2026년은 금액 한도 없음'));
    out.push(row('결정세액', wonText(r.finalTax), '산출세액 − 재산세 공제 − 세액공제', 'is-highlight'));
    out.push(row('농어촌특별세', wonText(r.ruralTax), '결정세액 × 20%'));
    out.push(row('총 납부세액', wonText(r.total), '결정세액 + 농어촌특별세', 'is-highlight'));
    return out.join('');
  }

  function jongbuPriceRows(r) {
    var out = [];
    for (var i = 0; i < r.priceTable.length; i++) {
      var t = r.priceTable[i];
      var cur = t.price === r.price;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + wonText(t.price) + (cur ? ' (입력)' : '') + '</td><td>' + wonText(t.base) +
        '</td><td>' + wonText(t.grossTax) + '</td><td>' + wonText(t.propertyCredit) + '</td><td>' + wonText(t.finalTax) +
        '</td><td>' + wonText(t.ruralTax) + '</td><td>' + wonText(t.total) + '</td></tr>');
    }
    return out.join('');
  }

  function jongbuNote(r) {
    if (r.belowThreshold) {
      return r.yearLabel + ' 기준 공시가격 ' + wonText(r.price) + '은 납세의무 기준(' + wonText(r.threshold) + ' 초과) 이하라 종합부동산세가 0원입니다. ' +
        '같은 조건의 반대 연도 계산 결과는 아래 표를 참고하세요.';
    }
    return r.yearLabel + ' 공시가격 ' + wonText(r.price) + ' · ' + r.householdLabel + (r.one ? (r.resident ? ' 거주' : ' 비거주') : '') + ' 기준 종합부동산세는 결정세액 ' +
      wonText(r.finalTax) + ' + 농어촌특별세 ' + wonText(r.ruralTax) + ' = 총 ' + wonText(r.total) + '입니다. ' +
      '과세표준 ' + wonText(r.base) + ' × 누진세율 = 산출세액 ' + wonText(r.grossTax) + ', 재산세 공제 ' + wonText(r.propertyCredit) +
      ', 1세대 1주택 세액공제 ' + wonText(r.taxCredit) + '(' + r.creditRatePct + '%)을 차례로 뺐습니다.';
  }

  function renderJongbu(input) {
    var r = Calc.jongbuTaxCalc(input);
    lastJongbu = r;
    setBadge('out-jb-verdict', r);
    if (!r.valid) {
      ['out-jb-hero', 'out-jb-hero-sub', 'out-jb-deduction', 'out-jb-base', 'out-jb-gross', 'out-jb-credit',
        'out-jb-rate', 'out-jb-taxcredit', 'out-jb-final', 'out-jb-rural', 'out-jb-total', 'out-jb-other'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('jb-calc-body', '');
      UI.html('jb-price-body', '');
      UI.text('jb-note', '공시가격을 입력하면 종합부동산세와 농어촌특별세를 계산합니다.');
      listWarnings('jb-warning', ['공시가격 합산액을 0보다 크게 입력하세요.']);
      return r;
    }
    var otherYear = r.year === '2027' ? '2026' : '2027';
    var other = Calc.jongbuTaxCalc({
      year: otherYear, price: r.price, household: r.household, resident: r.resident,
      sharePct: r.sharePct, age: r.age, years: r.years, liveYears: r.liveYears,
      actualPropertyTax: r.actualPropertyTax, _noTable: true
    });
    UI.text('out-jb-hero', wonText(r.total));
    UI.text('out-jb-hero-sub', r.yearLabel + ' 공시가격 ' + wonText(r.price) + ' · ' + r.householdLabel + (r.one ? (r.resident ? ' · 거주' : ' · 비거주') : '') +
      ' · 공제 ' + wonText(r.deduction) + ' → 과세표준 ' + wonText(r.base) + ' · 산출세액 ' + wonText(r.grossTax));
    UI.text('out-jb-deduction', wonText(r.deduction));
    UI.text('out-jb-base', wonText(r.base));
    UI.text('out-jb-gross', wonText(r.grossTax));
    UI.text('out-jb-credit', wonText(r.propertyCredit));
    UI.text('out-jb-rate', r.one ? (r.creditRatePct + '%') : '—');
    UI.text('out-jb-taxcredit', wonText(r.taxCredit));
    UI.text('out-jb-final', wonText(r.finalTax));
    UI.text('out-jb-rural', wonText(r.ruralTax));
    UI.text('out-jb-total', wonText(r.total));
    UI.text('out-jb-other', other.yearLabel + ' ' + wonText(other.total));
    UI.html('jb-calc-body', jongbuRows(r));
    UI.html('jb-price-body', jongbuPriceRows(r));
    UI.text('jb-note', jongbuNote(r));
    listWarnings('jb-warning', r.warnings);
    return r;
  }

  function render() {
    lastTab = currentTab();
    if ($('hp-grid')) $('hp-grid').hidden = lastTab !== 'property';
    if ($('jb-grid')) $('jb-grid').hidden = lastTab !== 'jongbu';
    if ($('hp-tables')) $('hp-tables').hidden = lastTab !== 'property';
    if ($('jb-tables')) $('jb-tables').hidden = lastTab !== 'jongbu';
    renderProperty(propertyInput());
    renderJongbu(jongbuInput());
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    if (lastTab === 'jongbu') {
      var j = lastJongbu;
      if (!j || !j.valid) { lastSummary = ''; lastCard = null; return; }
      var jc = j.yearLabel + ' 공시 ' + wonText(j.price) + ' · ' + j.householdLabel + (j.one ? (j.resident ? ' 거주' : ' 비거주') : '') +
        ' · ' + j.age + '세 · 보유 ' + j.years + '년';
      lastSummary =
        '[세후지갑 종합부동산세]\n' +
        '조건: ' + jc + '\n' +
        '· 기본공제: ' + wonText(j.deduction) + '\n' +
        '· 과세표준: ' + wonText(j.base) + '\n' +
        '· 산출세액: ' + wonText(j.grossTax) + '\n' +
        '· 재산세 공제: ' + wonText(j.propertyCredit) + '\n' +
        '· 1세대 1주택 세액공제: ' + wonText(j.taxCredit) + ' (' + j.creditRatePct + '%' + (j.creditLimit > 0 ? ', 한도 800만 원' : '') + ')\n' +
        '· 결정세액: ' + wonText(j.finalTax) + '\n' +
        '· 농어촌특별세: ' + wonText(j.ruralTax) + '\n' +
        '· 총 납부세액: ' + wonText(j.total);
      lastCard = {
        title: '종합부동산세 · 보유세',
        subtitle: jc,
        headline: { label: '총 납부세액 (농특세 포함)', value: wonText(j.total), sub: '결정세액 ' + wonText(j.finalTax) + ' · 산출세액 ' + wonText(j.grossTax) + ' · 재산세 공제 ' + wonText(j.propertyCredit) },
        rows: [
          { label: '과세표준', value: wonText(j.base) },
          { label: '산출세액', value: wonText(j.grossTax) },
          { label: '재산세 공제', value: wonText(j.propertyCredit) },
          { label: '1주택 세액공제', value: wonText(j.taxCredit) },
          { label: '결정세액', value: wonText(j.finalTax) },
          { label: '농어촌특별세', value: wonText(j.ruralTax) }
        ],
        notes: [
          j.source + '. 공정시장가액비율 ' + j.ratioPct + '%, 기본공제 ' + wonText(j.deduction) + ', 재산세 공제는 표준세액 추정, 농어촌특별세는 결정세액의 20%.',
          '세부담상한(전년 대비 150%), 부부 공동명의·지분 과세, 합산배제·일시적 2주택·상속주택 특례는 반영하지 않은 참고용 추정치입니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
      return;
    }
    var p = lastProperty;
    if (!p || !p.valid) { lastSummary = ''; lastCard = null; return; }
    var pc = p.yearLabel + ' 공시 ' + wonText(p.price) + ' · ' + (p.oneHouse ? '1세대 1주택' : '일반') + (p.city ? ' · 도시지역분 포함' : ' · 도시지역분 제외');
    lastSummary =
      '[세후지갑 재산세 (주택)]\n' +
      '조건: ' + pc + '\n' +
      '· 공정시장가액비율: ' + p.ratioPct + '%\n' +
      '· 과세표준: ' + wonText(p.base) + '\n' +
      '· 재산세 본세: ' + wonText(p.tax) + ' (' + p.rateLabel + ')\n' +
      '· 도시지역분: ' + wonText(p.cityTax) + '\n' +
      '· 지방교육세: ' + wonText(p.eduTax) + '\n' +
      '· 연간 합계: ' + wonText(p.total) + '\n' +
      '· 7월: ' + wonText(p.july) + ' / 9월: ' + wonText(p.september);
    lastCard = {
      title: '재산세 (주택)',
      subtitle: pc,
      headline: { label: '연간 재산세 합계', value: wonText(p.total), sub: '본세 ' + wonText(p.tax) + ' · 도시지역분 ' + wonText(p.cityTax) + ' · 지방교육세 ' + wonText(p.eduTax) },
      rows: [
        { label: '과세표준', value: wonText(p.base) },
        { label: '재산세 본세', value: wonText(p.tax) },
        { label: '도시지역분', value: wonText(p.cityTax) },
        { label: '지방교육세', value: wonText(p.eduTax) },
        { label: '7월 납부', value: wonText(p.july) },
        { label: '9월 납부', value: wonText(p.september) }
      ],
      notes: [
        p.source + '. 공시가격 × ' + p.ratioPct + '% = 과세표준, ' + p.rateLabel + ' 누진세율(0.05~0.4%), 도시지역분 0.14%, 지방교육세는 본세의 20%.',
        '지역자원시설세(소방분), 과세표준상한(전년 대비 5% 내), 지자체 조례 감면은 반영하지 않은 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var hpForm = $('hp-form');
    var jbForm = $('jb-form');
    if (!hpForm && !jbForm) return;

    if ($('hp-price')) UI.bindNumberInput($('hp-price'), render);
    if ($('jb-price')) UI.bindNumberInput($('jb-price'), render);
    if ($('jb-prop-tax')) UI.bindNumberInput($('jb-prop-tax'), render);
    [hpForm, jbForm].forEach(function (form) {
      if (!form) return;
      form.addEventListener('input', render);
      form.addEventListener('change', render);
      UI.bindChips(form, render);
    });

    ['tab-hold-property', 'tab-hold-jongbu', 'hp-year-2026', 'hp-year-2027', 'hp-onehouse-y', 'hp-onehouse-n',
      'hp-city-y', 'hp-city-n', 'jb-year-2026', 'jb-year-2027', 'jb-house-one', 'jb-house-two', 'jb-house-three',
      'jb-resident-y', 'jb-resident-n'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'holding-tax.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-holding-tax-' + SHARE.stamp() + '.png'; },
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
