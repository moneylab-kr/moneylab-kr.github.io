/* =========================================================
   1세대 1주택 양도세 비과세 & 생애최초 취득세 감면 (housing-tax-benefit.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.housingTaxBenefitCalc 하나로만 합니다.
   · ① 양도세 비과세: 보유 2년, 취득 당시 조정대상지역이면 거주 2년,
     일시적 2주택(3년, 둘 다 조정대상지역이면 2년) 3년 내 처분 체크,
     12억 원 초과 고가주택 초과분 안분 비과세
   · ② 생애최초 취득세 감면: 12억 원 이하·본인·배우자 무주택·성인·
     유상취득·본인 거주 목적, 200만 원(소형·인구감소지역 300만 원) 한도
     + 2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호·국회 대안 2224184, 2027-01-01 시행):
       2027.1.1. 이후 취득분부터 주거용 오피스텔 포함, 40세 미만 300만 원,
       전용 40㎡ 이하·시가표준액 2억(수도권 4억) 이하 주택등 1채 처분 시 무주택 간주
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function setMoney(id, v) { if ($(id)) $(id).value = UI.won(v); }
  function setInt(id, v) { if ($(id)) $(id).value = String(v); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readTab() {
    return isChecked('tab-hb-first') ? 'first' : 'transfer';
  }

  function readCaseKey() {
    if (isChecked('hb-case-multi')) return 'multi';
    if (isChecked('hb-case-temp')) return 'temp';
    return 'one';
  }

  function readInput() {
    return {
      tab: readTab(),
      salePrice: val('hb-sale'),
      acquirePrice: val('hb-acq'),
      holdYears: val('hb-hold-y'),
      holdMonths: val('hb-hold-m'),
      liveYears: val('hb-live-y'),
      liveMonths: val('hb-live-m'),
      caseKey: readCaseKey(),
      sameHousehold: isChecked('hb-household'),
      acquiredAdjusted: isChecked('hb-adj'),
      tempYears: val('hb-temp-years'),
      tempBothAdjusted: isChecked('hb-temp-both'),
      tempGapOk: isChecked('hb-temp-gap'),
      price: val('hb-price'),
      areaOver85: isChecked('hb-area85'),
      small: isChecked('hb-small'),
      noHouse: isChecked('hb-nohouse'),
      adult: isChecked('hb-adult'),
      paid: isChecked('hb-paid'),
      reside3: isChecked('hb-reside3'),
      propertyType: isChecked('hb-prop-officetel') ? 'officetel' : 'house',
      under40: isChecked('hb-under40'),
      disposedSmall: isChecked('hb-disposed')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      tab: readTab(),
      sale: val('hb-sale'),
      acquire: val('hb-acq'),
      holdY: val('hb-hold-y'),
      holdM: val('hb-hold-m'),
      liveY: val('hb-live-y'),
      liveM: val('hb-live-m'),
      'case': readCaseKey(),
      tempYears: val('hb-temp-years'),
      tempBoth: isChecked('hb-temp-both') ? '1' : '0',
      tempGap: isChecked('hb-temp-gap') ? '1' : '0',
      household: isChecked('hb-household') ? '1' : '0',
      adj: isChecked('hb-adj') ? '1' : '0',
      price: val('hb-price'),
      area85: isChecked('hb-area85') ? '1' : '0',
      small: isChecked('hb-small') ? '1' : '0',
      nohouse: isChecked('hb-nohouse') ? '1' : '0',
      adult: isChecked('hb-adult') ? '1' : '0',
      paid: isChecked('hb-paid') ? '1' : '0',
      reside3: isChecked('hb-reside3') ? '1' : '0',
      prop: isChecked('hb-prop-officetel') ? 'officetel' : 'house',
      u40: isChecked('hb-under40') ? '1' : '0',
      dsp: isChecked('hb-disposed') ? '1' : '0'
    };
  }

  function setBool(id, v) {
    var el = $(id);
    if (el) el.checked = (v === '1' || v === 1 || v === true || v === 'true');
  }

  function applyParams(q) {
    var applied = false;
    if (q.tab === 'transfer' || q.tab === 'first') {
      var tr = $('tab-hb-transfer');
      var fi = $('tab-hb-first');
      if (tr) tr.checked = q.tab === 'transfer';
      if (fi) fi.checked = q.tab === 'first';
      applied = true;
    }
    if (q.sale != null && q.sale !== '' && $('hb-sale')) { setMoney('hb-sale', UI.parse(q.sale)); applied = true; }
    if (q.acquire != null && q.acquire !== '' && $('hb-acq')) { setMoney('hb-acq', UI.parse(q.acquire)); applied = true; }
    if (q.holdY != null && q.holdY !== '' && $('hb-hold-y')) { setInt('hb-hold-y', Math.max(0, Math.round(UI.parse(q.holdY)))); applied = true; }
    if (q.holdM != null && q.holdM !== '' && $('hb-hold-m')) { setInt('hb-hold-m', Math.max(0, Math.min(11, Math.round(UI.parse(q.holdM))))); applied = true; }
    if (q.liveY != null && q.liveY !== '' && $('hb-live-y')) { setInt('hb-live-y', Math.max(0, Math.round(UI.parse(q.liveY)))); applied = true; }
    if (q.liveM != null && q.liveM !== '' && $('hb-live-m')) { setInt('hb-live-m', Math.max(0, Math.min(11, Math.round(UI.parse(q.liveM))))); applied = true; }
    if (q['case'] === 'one' || q['case'] === 'temp' || q['case'] === 'multi') {
      var map = { one: 'hb-case-one', temp: 'hb-case-temp', multi: 'hb-case-multi' };
      var radio = $(map[q['case']]);
      if (radio) { radio.checked = true; applied = true; }
    }
    if (q.tempYears != null && q.tempYears !== '' && $('hb-temp-years')) {
      $('hb-temp-years').value = String(UI.parse(q.tempYears)); applied = true;
    }
    if (q.tempBoth != null && q.tempBoth !== '') { setBool('hb-temp-both', q.tempBoth); applied = true; }
    if (q.tempGap != null && q.tempGap !== '') { setBool('hb-temp-gap', q.tempGap); applied = true; }
    if (q.household != null && q.household !== '') { setBool('hb-household', q.household); applied = true; }
    if (q.adj != null && q.adj !== '') { setBool('hb-adj', q.adj); applied = true; }
    if (q.price != null && q.price !== '' && $('hb-price')) { setMoney('hb-price', UI.parse(q.price)); applied = true; }
    if (q.area85 != null && q.area85 !== '') { setBool('hb-area85', q.area85); applied = true; }
    if (q.small != null && q.small !== '') { setBool('hb-small', q.small); applied = true; }
    if (q.nohouse != null && q.nohouse !== '') { setBool('hb-nohouse', q.nohouse); applied = true; }
    if (q.adult != null && q.adult !== '') { setBool('hb-adult', q.adult); applied = true; }
    if (q.paid != null && q.paid !== '') { setBool('hb-paid', q.paid); applied = true; }
    if (q.reside3 != null && q.reside3 !== '') { setBool('hb-reside3', q.reside3); applied = true; }
    if (q.prop === 'house' || q.prop === 'officetel') {
      var pr = $(q.prop === 'officetel' ? 'hb-prop-officetel' : 'hb-prop-house');
      if (pr) { pr.checked = true; applied = true; }
    }
    if (q.u40 != null && q.u40 !== '') { setBool('hb-under40', q.u40); applied = true; }
    if (q.dsp != null && q.dsp !== '') { setBool('hb-disposed', q.dsp); applied = true; }
    syncPanels();
    return applied;
  }

  function recoValues() {
    return {
      sale: String(val('hb-sale')),
      acquire: String(val('hb-acq')),
      holdY: String(val('hb-hold-y')),
      holdM: String(val('hb-hold-m')),
      liveY: String(val('hb-live-y')),
      liveM: String(val('hb-live-m')),
      price: String(val('hb-price'))
    };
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
    el.textContent = (r && r.valid) ? r.verdict : '—';
  }

  function checkRows(checks) {
    var rows = [];
    for (var i = 0; i < checks.length; i++) {
      var c = checks[i];
      var color = c.pass ? 'var(--good)' : 'var(--warn)';
      rows.push(
        '<tr>' +
        '<td>' + UI.escape(c.label) + '</td>' +
        '<td style="color:' + color + ';font-weight:700">' + (c.pass ? '통과' : '미충족') + '</td>' +
        '<td>' + UI.escape(c.detail) + '</td>' +
        '</tr>');
    }
    return rows.join('');
  }

  function syncPanels() {
    var tab = readTab();
    if ($('hb-transfer-grid')) $('hb-transfer-grid').hidden = tab !== 'transfer';
    if ($('hb-first-grid')) $('hb-first-grid').hidden = tab !== 'first';
    if ($('hb-t-check-wrap')) $('hb-t-check-wrap').hidden = tab !== 'transfer';
    if ($('hb-f-check-wrap')) $('hb-f-check-wrap').hidden = tab !== 'first';
    if ($('hb-temp-panel')) $('hb-temp-panel').hidden = readCaseKey() !== 'temp';
  }

  /* ---------- 양도세 비과세 표시 ---------- */
  function transferHero(t) {
    if (!t.valid) {
      return { label: '비과세 양도차익', value: '—', sub: '양도가액과 취득가액을 입력하면 비과세 판정과 고가주택 안분 과세를 계산합니다.' };
    }
    if (t.exemptEligible) {
      var sub = t.fullExempt
        ? '양도차익 ' + wonText(t.gain) + ' 전액 비과세 · 양도가액 ' + wonText(t.sale) + ' (12억 원 이하)'
        : '양도차익 ' + wonText(t.gain) + ' 중 ' + wonText(t.exemptGain) + ' 비과세 · 과세대상 ' + wonText(t.taxableGain) +
          ' (양도가액의 ' + pctText(t.taxableRatioPct, 2) + ')';
      return { label: '비과세 양도차익', value: wonText(t.exemptGain), sub: sub };
    }
    return {
      label: '과세대상 양도차익 (비과세 불가)',
      value: wonText(t.taxableGain),
      sub: '1세대 1주택 비과세 요건 미충족 · 양도차익 ' + wonText(t.gain) + ' 전액 과세'
    };
  }

  function transferSummary(t) {
    if (!t || !t.valid) {
      return '양도가액과 취득가액을 입력하면 1세대 1주택 비과세 여부와 12억 원 초과 고가주택 안분 과세를 판정합니다.';
    }
    var s = '양도가액 ' + wonText(t.sale) + ', 취득가액 ' + wonText(t.acquire) + ' → 양도차익 ' + wonText(t.gain) + '입니다. ';
    if (t.fullExempt) {
      s += '보유 ' + t.holdYears + '년 ' + t.holdMonthsPart + '개월, 1세대 1주택 요건을 갖추고 양도가액이 12억 원 이하라 양도차익 전액이 비과세됩니다.';
    } else if (t.exemptEligible && t.highPrice) {
      s += '비과세 요건은 갖췄지만 양도가액이 12억 원을 넘는 고가주택이라, 양도차익 × (양도가액 − 12억 원) ÷ 양도가액 = ' +
        wonText(t.taxableGain) + '만 과세하고 ' + wonText(t.exemptGain) + '은 비과세됩니다.';
    } else {
      s += '비과세 요건을 충족하지 못해 양도차익 전액 ' + wonText(t.taxableGain) + '이 과세 대상입니다. 실제 세액은 양도소득세 계산기에서 장기보유특별공제·기본세율을 적용해 확인하세요.';
    }
    if (t.caseKey === 'temp') {
      s += ' 일시적 2주택은 신규 주택 취득 후 ' + t.tempLimit + '년 이내 종전 주택 처분 여부로 판정했습니다.';
    }
    return s;
  }

  /* ---------- 생애최초 취득세 감면 표시 ---------- */
  function firstHero(f) {
    if (!f.valid) {
      return { label: '예상 취득세 감면액', value: '—', sub: '취득가액을 입력하면 생애최초 취득세 감면 요건과 감면액을 계산합니다.' };
    }
    if (f.eligible) {
      return {
        label: '예상 취득세 감면액',
        value: wonText(f.relief),
        sub: '산출 취득세 ' + wonText(f.acquisitionTax) + ' − 감면 ' + wonText(f.relief) +
          ' → 납부 취득세 ' + wonText(f.taxAfterRelief) + ' (+ 지방교육세 ' + wonText(f.educationTax) +
          (f.ruralTax > 0 ? ' + 농특세 ' + wonText(f.ruralTax) : '') + ')'
      };
    }
    return {
      label: '예상 취득세 감면액',
      value: '0원',
      sub: '감면 요건 미충족 · 산출 취득세 ' + wonText(f.acquisitionTax) + '을 표준세율로 계산했습니다.'
    };
  }

  function firstSummary(f) {
    if (!f || !f.valid) {
      return '취득가액을 입력하면 생애최초 주택등 구입 취득세 감면 요건과 200만·300만 원 한도 감면액을 판정합니다.';
    }
    var what = f.propertyType === 'officetel' ? '주거용 오피스텔' : '주택';
    if (f.eligible) {
      var s = '취득가액 ' + wonText(f.price) + ' ' + what + '은 생애최초 취득세 감면 대상입니다. 취득세율 ' + pctText(f.ratePct, 4) +
        '를 적용한 산출 취득세 ' + wonText(f.acquisitionTax) + '에서 감면 한도 ' + wonText(f.limit) + '(' + f.limitBasis + ')만큼 ' + wonText(f.relief) +
        '을 빼고, 지방교육세 ' + wonText(f.educationTax) +
        (f.ruralTax > 0 ? ', 농어촌특별세 ' + wonText(f.ruralTax) : '') + '을 더해 총 ' + wonText(f.total) + '을 냅니다. ';
      s += '취득일부터 3년 이내에 이 ' + (f.propertyType === 'officetel' ? '오피스텔' : '주택') + '을 매각·증여하거나 임대하면 감면받은 세액을 추징합니다. ';
      s += '2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호·국회 대안 2224184, 2027-01-01 시행) 기준이며, 2027년 1월 1일 이후 취득분부터 주거용 오피스텔 포함·40세 미만 300만 원이 적용됩니다.';
      return s;
    }
    return '생애최초 취득세 감면 요건을 충족하지 못해 감면 없이 표준세율로 계산했습니다. 산출 취득세 ' +
      wonText(f.acquisitionTax) + ', 지방교육세 ' + wonText(f.educationTax) +
      (f.ruralTax > 0 ? ', 농어촌특별세 ' + wonText(f.ruralTax) : '') + ', 합계 ' + wonText(f.total) + '입니다.';
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare(r) {
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    if (r.tab === 'transfer') {
      var t = r.transfer;
      var cond = '양도 ' + wonText(t.sale) + ' · 취득 ' + wonText(t.acquire) + ' · 보유 ' + t.holdYears + '년 ' + t.holdMonthsPart +
        '개월 · 거주 ' + t.liveYears + '년 ' + t.liveMonthsPart + '개월 · ' +
        (t.caseKey === 'temp' ? '일시적 2주택(' + t.tempYears + '년 내 처분)' : (t.caseKey === 'multi' ? '다주택' : '1세대 1주택')) +
        ' · ' + (t.acquiredAdjusted ? '취득 당시 조정대상지역' : '조정대상지역 아님');
      lastSummary =
        '[세후지갑 1세대 1주택 양도세 비과세 판정]\n' +
        '조건: ' + cond + '\n' +
        '· 판정: ' + t.verdict + '\n' +
        '· 양도차익: ' + wonText(t.gain) + '\n' +
        '· 비과세 양도차익: ' + wonText(t.exemptGain) + '\n' +
        '· 과세대상 양도차익: ' + wonText(t.taxableGain) + ' (양도가액의 ' + pctText(t.taxableRatioPct, 2) + ')\n' +
        '· 양도가액 12억 원 초과분: ' + wonText(t.overAmount);
      lastCard = {
        title: '1세대 1주택 양도세 비과세',
        subtitle: cond,
        headline: {
          label: t.exemptEligible ? '비과세 양도차익' : '과세대상 양도차익',
          value: t.exemptEligible ? wonText(t.exemptGain) : wonText(t.taxableGain),
          sub: t.verdict + ' · 양도차익 ' + wonText(t.gain)
        },
        rows: [
          { label: '양도가액', value: wonText(t.sale) },
          { label: '취득가액', value: wonText(t.acquire) },
          { label: '양도차익', value: wonText(t.gain) },
          { label: '비과세 양도차익', value: wonText(t.exemptGain) },
          { label: '과세대상 양도차익', value: wonText(t.taxableGain) },
          { label: '과세 비율', value: pctText(t.taxableRatioPct, 2) },
          { label: '보유 기간', value: t.holdYears + '년 ' + t.holdMonthsPart + '개월' },
          { label: '거주 기간', value: t.liveYears + '년 ' + t.liveMonthsPart + '개월' },
          { label: '양도가액 12억 원 초과분', value: wonText(t.overAmount) }
        ],
        notes: [
          '1세대 1주택 비과세는 보유 2년 이상, 취득 당시 조정대상지역이면 거주 2년 이상, 양도가액 12억 원 이하일 때 전액 비과세입니다.',
          '12억 원 초과 고가주택은 양도차익 × (양도가액 − 12억 원) ÷ 양도가액 만큼만 과세합니다. 장기보유특별공제·세율은 양도소득세 계산기에서 확인하세요.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      var f = r.first;
      var typeLabel = f.propertyType === 'officetel' ? '주거용 오피스텔' : '주택';
      var cond2 = '취득가액 ' + wonText(f.price) + ' · ' + typeLabel + ' · ' + (f.small ? '소형·인구감소지역(300만 원 한도)' : '그 밖의 주택등(200만 원 한도)') +
        (f.under40 ? ' · 만 40세 미만(300만 원 한도)' : '') +
        ' · ' + (f.noHouse ? (f.disposedSmall ? '소형 주택등 처분 특례' : '본인·배우자 무주택') : '무주택 아님') + ' · ' + (f.areaOver85 ? '전용 85㎡ 초과' : '전용 85㎡ 이하');
      lastSummary =
        '[세후지갑 생애최초 취득세 감면 판정]\n' +
        '조건: ' + cond2 + '\n' +
        '· 판정: ' + f.verdict + '\n' +
        '· 취득세율: ' + pctText(f.ratePct, 4) + ' · 산출 취득세 ' + wonText(f.acquisitionTax) + '\n' +
        '· 감면 한도 ' + wonText(f.limit) + ' · 감면액 ' + wonText(f.relief) + ' · 감면 후 취득세 ' + wonText(f.taxAfterRelief) + '\n' +
        '· 지방교육세 ' + wonText(f.educationTax) + ' · 농어촌특별세 ' + wonText(f.ruralTax) + ' · 총 납부 ' + wonText(f.total);
      lastCard = {
        title: '생애최초 취득세 감면',
        subtitle: cond2,
        headline: {
          label: '예상 취득세 감면액',
          value: wonText(f.relief),
          sub: f.verdict + ' · 취득세 ' + wonText(f.acquisitionTax) + ' → 납부 ' + wonText(f.taxAfterRelief)
        },
        rows: [
          { label: '취득가액', value: wonText(f.price) },
          { label: '취득세율', value: pctText(f.ratePct, 4) },
          { label: '산출 취득세', value: wonText(f.acquisitionTax) },
          { label: '감면 한도', value: wonText(f.limit) },
          { label: '감면액', value: wonText(f.relief) },
          { label: '감면 후 취득세', value: wonText(f.taxAfterRelief) },
          { label: '지방교육세', value: wonText(f.educationTax) },
          { label: '농어촌특별세', value: wonText(f.ruralTax) },
          { label: '취득세 등 총 납부', value: wonText(f.total) }
        ],
        notes: [
          '생애최초 취득세 감면은 취득당시가액 12억 원 이하 주택등, 본인·배우자 무주택, 성인·대한민국 국민, 유상취득, 본인 거주 목적일 때 적용됩니다(2028.12.31까지 취득분).',
          '2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호·국회 대안 2224184, 2027-01-01 시행) — 2027.1.1. 이후 취득분부터 주거용 오피스텔 포함·40세 미만 300만 원. 그 밖의 주택등은 200만 원, 소형(전용 60㎡ 이하)·인구감소지역 주택등은 300만 원 한도입니다. 취득일부터 3년 이내 매각·증여·임대하면 감면액을 추징합니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    }
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    syncPanels();
    var r = Calc.housingTaxBenefitCalc(readInput());
    last = r;

    /* ① 양도세 비과세 */
    var t = r.transfer;
    setBadge('out-hb-t-verdict', t);
    var th = transferHero(t);
    UI.text('out-hb-t-hero-label', th.label);
    UI.text('out-hb-t-hero', th.value);
    UI.text('out-hb-t-hero-sub', th.sub);
    if (!t.valid) {
      ['out-hb-t-gain', 'out-hb-t-exempt-gain', 'out-hb-t-taxable-gain', 'out-hb-t-taxable-ratio',
        'out-hb-t-hold', 'out-hb-t-live', 'out-hb-t-over', 'out-hb-t-temp-limit'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('hb-t-check-body', '');
    } else {
      UI.text('out-hb-t-gain', wonText(t.gain));
      UI.text('out-hb-t-exempt-gain', wonText(t.exemptGain));
      UI.text('out-hb-t-taxable-gain', wonText(t.taxableGain));
      UI.text('out-hb-t-taxable-ratio', pctText(t.taxableRatioPct, 2));
      UI.text('out-hb-t-hold', t.holdYears + '년 ' + t.holdMonthsPart + '개월');
      UI.text('out-hb-t-live', t.liveYears + '년 ' + t.liveMonthsPart + '개월');
      UI.text('out-hb-t-over', wonText(t.overAmount));
      UI.text('out-hb-t-temp-limit', t.caseKey === 'temp'
        ? '처분 ' + t.tempYears + '년 / 기준 ' + t.tempLimit + '년'
        : '해당 없음');
      UI.html('hb-t-check-body', checkRows(t.checks));
    }
    UI.text('hb-t-summary', transferSummary(t));
    listWarnings('hb-t-warning', t.warnings);

    /* ② 생애최초 취득세 감면 */
    var f = r.first;
    setBadge('out-hb-f-verdict', f);
    var fh = firstHero(f);
    UI.text('out-hb-f-hero-label', fh.label);
    UI.text('out-hb-f-hero', fh.value);
    UI.text('out-hb-f-hero-sub', fh.sub);
    if (!f.valid) {
      ['out-hb-f-rate', 'out-hb-f-tax', 'out-hb-f-limit', 'out-hb-f-relief', 'out-hb-f-after',
        'out-hb-f-edu', 'out-hb-f-rural', 'out-hb-f-total'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('hb-f-check-body', '');
    } else {
      UI.text('out-hb-f-rate', pctText(f.ratePct, 4));
      UI.text('out-hb-f-tax', wonText(f.acquisitionTax));
      UI.text('out-hb-f-limit', wonText(f.limit));
      UI.text('out-hb-f-relief', wonText(f.relief));
      UI.text('out-hb-f-after', wonText(f.taxAfterRelief));
      UI.text('out-hb-f-edu', wonText(f.educationTax));
      UI.text('out-hb-f-rural', wonText(f.ruralTax));
      UI.text('out-hb-f-total', wonText(f.total));
      UI.html('hb-f-check-body', checkRows(f.checks));
    }
    UI.text('hb-f-summary', firstSummary(f));
    listWarnings('hb-f-warning', f.warnings);

    buildShare(r);
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('hb-transfer-form') || !$('hb-first-form')) return;

    ['hb-sale', 'hb-acq', 'hb-price'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['hb-hold-y', 'hb-hold-m', 'hb-live-y', 'hb-live-m', 'hb-temp-years'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var tForm = $('hb-transfer-form');
    var fForm = $('hb-first-form');
    tForm.addEventListener('input', render);
    tForm.addEventListener('change', render);
    fForm.addEventListener('input', render);
    fForm.addEventListener('change', render);
    UI.bindChips(tForm, render);
    UI.bindChips(fForm, render);

    ['tab-hb-transfer', 'tab-hb-first'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'housing-tax-benefit.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-housing-tax-benefit-' + SHARE.stamp() + '.png'; },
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
