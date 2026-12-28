/* =========================================================
   국내 주식 양도소득세 · 증권거래세 · 배당 실수익 (capital-gains-stock.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.stockGainCalc 하나로만 합니다.
   - 소득세법 제94조·제104조(2026.7.1 시행), 시행령 제157조(2026.12.3 시행)
   - 대주주: 코스피 1%·코스닥 2%·코넥스 4% 이상 또는 종목당 시가총액 50억 원 이상
   - 증권거래세(2026): 코스피 0.20%(거래세 0.05% + 농특세 0.15%), 코스닥 0.20%,
     코넥스 0.10%, 비상장 0.35%, ETF 면제
   - 배당소득세 15.4%, 금융소득 2,000만 원 초과 시 종합과세
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var byId = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function rawVal(id) { return $(id) ? String($(id).value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var MARKETS = ['kospi', 'kosdaq', 'konex', 'unlisted', 'etfDomestic', 'etfOther'];
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function currentMarket() {
    for (var i = 0; i < MARKETS.length; i++) {
      if (isChecked('sg-mkt-' + MARKETS[i].toLowerCase())) return MARKETS[i];
    }
    return 'kospi';
  }

  function readInput() {
    var basisText = rawVal('sg-basis').replace(/[^0-9]/g, '');
    return {
      market: currentMarket(),
      major: isChecked('sg-major-y'),
      sme: isChecked('sg-sme'),
      shortTerm: isChecked('sg-short'),
      buy: val('sg-buy'),
      sell: val('sg-sell'),
      expense: val('sg-exp'),
      basisGain: basisText === '' ? null : val('sg-basis'),
      dividend: val('sg-div')
    };
  }

  function contextParams() {
    return {
      market: currentMarket(),
      major: isChecked('sg-major-y') ? '1' : '0',
      sme: isChecked('sg-sme') ? '1' : '0',
      short: isChecked('sg-short') ? '1' : '0',
      buy: String(Math.round(val('sg-buy'))),
      sell: String(Math.round(val('sg-sell'))),
      exp: String(Math.round(val('sg-exp'))),
      basis: rawVal('sg-basis').replace(/[^0-9]/g, ''),
      div: String(Math.round(val('sg-div')))
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.market && MARKETS.indexOf(String(q.market)) >= 0) {
      var mk = String(q.market);
      for (var mi = 0; mi < MARKETS.length; mi++) {
        var el = byId('sg-mkt-' + MARKETS[mi].toLowerCase());
        if (el) el.checked = (MARKETS[mi] === mk);
      }
      applied = true;
    }
    if (q.major != null && q.major !== '') {
      var isMajor = q.major === '1' || q.major === 'true';
      if ($('sg-major-y')) { $('sg-major-y').checked = isMajor; $('sg-major-n').checked = !isMajor; applied = true; }
    }
    if (q.sme != null && q.sme !== '') {
      if ($('sg-sme')) { $('sg-sme').checked = (q.sme === '1' || q.sme === 'true'); applied = true; }
    }
    if (q.short != null && q.short !== '') {
      if ($('sg-short')) { $('sg-short').checked = (q.short === '1' || q.short === 'true'); applied = true; }
    }
    if (q.buy != null && q.buy !== '') {
      var b = UI.parse(q.buy);
      if (isFinite(b) && b >= 0 && $('sg-buy')) { $('sg-buy').value = UI.won(b); applied = true; }
    }
    if (q.sell != null && q.sell !== '') {
      var s = UI.parse(q.sell);
      if (isFinite(s) && s >= 0 && $('sg-sell')) { $('sg-sell').value = UI.won(s); applied = true; }
    }
    if (q.exp != null && q.exp !== '') {
      var e = UI.parse(q.exp);
      if (isFinite(e) && e >= 0 && $('sg-exp')) { $('sg-exp').value = UI.won(e); applied = true; }
    }
    if (q.basis != null) {
      if ($('sg-basis')) { $('sg-basis').value = q.basis === '' ? '' : UI.won(UI.parse(q.basis)); applied = true; }
    }
    if (q.div != null && q.div !== '') {
      var d = UI.parse(q.div);
      if (isFinite(d) && d >= 0 && $('sg-div')) { $('sg-div').value = UI.won(d); applied = true; }
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) out.sell = String(last.sell);
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function signedWonText(n) { return (n < 0 ? '−' : '+') + UI.won(Math.abs(n)) + '원'; }
  function pctText(n) { return (Math.round(n * 100) / 100) + '%'; }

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

  function setVerdictBadge(r) {
    var el = $('out-sg-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.verdictKey === 'safe') el.classList.add('badge--safe');
        else if (r.verdictKey === 'warn') el.classList.add('badge--warn');
        else if (r.verdictKey === 'over') el.classList.add('badge--over');
      }
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function conditionText(r) {
    var parts = [r.marketLabel];
    if (r.kind !== 'etfDomestic' && r.kind !== 'etfOther') {
      parts.push(r.major ? '대주주' : '대주주 아님');
      if (r.sme && r.major) parts.push('중소기업');
      if (r.major && r.shortTerm) parts.push('1년 미만 보유');
    }
    return parts.join(' · ');
  }

  function buildNote(r) {
    var parts = [];
    parts.push(conditionText(r) + ' 기준 양도차익 ' + wonText(r.gain) + '입니다.');
    if (r.exempt) {
      parts.push(r.kind === 'etfDomestic'
        ? '국내주식형 ETF 매매차익은 비과세이며 증권거래세도 면제됩니다.'
        : '상장주식 소액주주의 장내 양도차익은 비과세입니다. 매도 시 증권거래세만 부과됩니다.');
    } else if (r.kind === 'etfOther') {
      parts.push('기타 ETF는 매매차익과 과표기준가 상승분 중 적은 금액에 배당소득세 15.4%가 과세됩니다.');
    } else if (!(r.gain > 0)) {
      parts.push('양도차손이라 양도소득세는 0원입니다.');
    } else {
      parts.push('과세표준 ' + wonText(r.taxBase) + '에 ' + r.rateLabel + '를 적용해 양도소득세 ' +
        wonText(r.capitalTax) + '(소득세 ' + wonText(r.incomeTax) + ' + 지방소득세 ' + wonText(r.localTax) + ')이 나옵니다.');
    }
    if (r.transferTax > 0) {
      parts.push('증권거래세는 매도가액의 ' + pctText(r.transferPct) + '(' + r.transferNote + ')로 ' + wonText(r.transferTax) + '입니다.');
    }
    parts.push('총 세금 ' + wonText(r.totalTax) + '을 빼면 세후 실현손익은 ' + signedWonText(r.netProfit) + '입니다.');
    return parts.join(' ');
  }

  /* ---------- 표 ---------- */
  function calcBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var out = [];
    out.push(row('적용 구분', conditionText(r), '2026년 기준 · 소득세법 제104조·시행령 제157조'));
    out.push(row('양도가액', wonText(r.sell), '매도 금액'));
    out.push(row('취득가액', wonText(r.buy), '취득 단가 × 수량'));
    out.push(row('필요경비', wonText(r.expense), '수수료 등 (증권거래세 제외)'));
    out.push(row('양도차익', wonText(r.gain), wonText(r.sell) + ' − ' + wonText(r.buy) + ' − ' + wonText(r.expense), 'is-highlight'));
    if (r.exempt) {
      out.push(row('양도소득세', '0원', r.kind === 'etfDomestic' ? '국내주식형 ETF 매매차익 비과세' : '상장주식 소액주주 장내 양도 비과세'));
    } else if (r.kind === 'etfOther') {
      out.push(row('과세 대상 차익', wonText(r.taxBase), 'min(매매차익, 과표기준가 상승분)'));
      out.push(row('배당소득세 15.4%', wonText(r.capitalTax), '소득세 ' + wonText(r.incomeTax) + ' + 지방소득세 ' + wonText(r.localTax), 'is-highlight'));
    } else {
      out.push(row('양도소득 기본공제', wonText(Math.min(Math.max(0, r.gain), 2500000)), '연 250만 원 · 양도소득 합산 1회'));
      out.push(row('과세표준', wonText(r.taxBase), '양도차익 − 기본공제', 'is-highlight'));
      out.push(row('적용 세율', r.rateLabel, '세율 ' + r.ratePct + '% + 지방소득세 10%'));
      out.push(row('소득세', wonText(r.incomeTax), '과세표준 × ' + r.ratePct + '%' + (r.ratePct === 25 ? ' (3억 초과 누진)' : '') + (r.ratePct === 30 ? ' (1년 미만 보유)' : '')));
      out.push(row('지방소득세', wonText(r.localTax), '소득세 × 10%'));
      out.push(row('양도소득세 합계', wonText(r.capitalTax), '소득세 + 지방소득세'));
    }
    out.push(row('증권거래세', wonText(r.transferTax), r.transferTax > 0 ? '매도가액 × ' + pctText(r.transferPct) + ' (' + r.transferNote + ')' : r.transferNote));
    out.push(row('총 세금', wonText(r.totalTax), '양도소득세 + 증권거래세', 'is-highlight'));
    out.push(row('세후 실현손익', signedWonText(r.netProfit), '양도차익 − 총 세금', 'is-highlight'));
    return out.join('');
  }

  function currentScenarioKey(r) {
    if (r.kind === 'etfDomestic') return 'etfDomestic';
    if (r.kind === 'etfOther') return 'etfOther';
    if (r.kind === 'exemptListed') return r.market === 'kosdaq' ? 'kosdaqMinor' : 'kospiMinor';
    if (r.kind === 'major') return 'kospiMajor';
    return r.sme ? 'unlistedSme' : 'unlistedOther';
  }

  function compareBodyHtml(r) {
    var curKey = currentScenarioKey(r);
    var out = [];
    for (var i = 0; i < r.scenarios.length; i++) {
      var s = r.scenarios[i];
      var cur = s.key === curKey;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + UI.escape(s.label) + '</td><td>' +
        (s.ratePct > 0 ? s.ratePct + '%' : '비과세') + '</td><td>' + wonText(s.capitalTax) + '</td><td>' +
        wonText(s.transferTax) + '</td><td>' + wonText(s.totalTax) + '</td><td>' + signedWonText(s.netProfit) + '</td></tr>');
    }
    return out.join('');
  }

  function divBodyHtml(r) {
    var out = [];
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var tax14sh = Math.round(r.dividend * 14 / 100);
    var local14 = r.dividendTax - tax14sh;
    out.push(row('연간 배당금 (세전)', wonText(r.dividend), '국내 상장주식 현금배당'));
    out.push(row('배당소득세 15.4%', wonText(r.dividendTax), '소득세 14% ' + wonText(tax14sh) + ' + 지방소득세 1.4% ' + wonText(local14), 'is-highlight'));
    out.push(row('세후 배당금', wonText(r.dividendNet), '배당금 − 배당소득세'));
    if (r.dividendOver) {
      out.push(row('금융소득 2,000만 원 기준', '초과 ' + wonText(r.dividend - 20000000), '이자·배당 합산 2,000만 원 초과 → 종합과세 대상', 'is-highlight'));
    } else {
      out.push(row('금융소득 2,000만 원 기준', '여유 ' + wonText(20000000 - r.dividend), '이자·배당 합산 2,000만 원 이하 → 15.4% 원천징수로 종결'));
    }
    return out.join('');
  }

  function clearOutputs() {
    ['out-sg-hero', 'out-sg-hero-sub', 'out-sg-gain', 'out-sg-taxbase', 'out-sg-rate', 'out-sg-capital-tax',
      'out-sg-income-tax', 'out-sg-local-tax', 'out-sg-transfer-tax', 'out-sg-total-tax', 'out-sg-div-tax'].forEach(function (id) { UI.text(id, '—'); });
    UI.html('sg-calc-body', '');
    UI.html('sg-compare-body', '');
    UI.html('sg-div-body', '');
  }

  function render() {
    var input = readInput();
    var r = Calc.stockGainCalc(input);
    last = r;
    setVerdictBadge(r);

    if (!r.valid) {
      clearOutputs();
      UI.text('sg-note', '양도가액을 입력하면 양도소득세·증권거래세·배당소득세를 계산합니다.');
      listWarnings('sg-warning', ['양도가액이 0원입니다. 매도 금액을 입력하세요.']);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-sg-hero', signedWonText(r.netProfit));
    UI.text('out-sg-hero-sub', '양도차익 ' + wonText(r.gain) + ' · 총 세금 ' + wonText(r.totalTax) + ' (양도소득세 ' + wonText(r.capitalTax) + ' + 증권거래세 ' + wonText(r.transferTax) + ')');
    UI.text('out-sg-gain', wonText(r.gain));
    UI.text('out-sg-taxbase', r.exempt ? '—' : wonText(r.taxBase));
    UI.text('out-sg-rate', r.rateLabel);
    UI.text('out-sg-capital-tax', wonText(r.capitalTax));
    UI.text('out-sg-income-tax', wonText(r.incomeTax));
    UI.text('out-sg-local-tax', wonText(r.localTax));
    UI.text('out-sg-transfer-tax', wonText(r.transferTax));
    UI.text('out-sg-total-tax', wonText(r.totalTax));
    UI.text('out-sg-div-tax', r.dividend > 0 ? wonText(r.dividendTax) + ' (' + wonText(r.dividendNet) + ' 입금)' : '배당금 없음');

    UI.html('sg-calc-body', calcBodyHtml(r));
    UI.html('sg-compare-body', compareBodyHtml(r));
    UI.html('sg-div-body', divBodyHtml(r));
    UI.text('sg-note', buildNote(r));
    listWarnings('sg-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = conditionText(r) + ' · 취득 ' + wonText(r.buy) + ' → 양도 ' + wonText(r.sell);
    lastSummary =
      '[세후지갑 국내주식 양도소득세·증권거래세]\n' +
      '조건: ' + cond + '\n' +
      '· 양도차익: ' + wonText(r.gain) + '\n' +
      '· 과세표준: ' + wonText(r.taxBase) + '\n' +
      '· 적용 세율: ' + r.rateLabel + '\n' +
      '· 양도소득세(소득세+지방소득세): ' + wonText(r.capitalTax) + '\n' +
      '· 증권거래세: ' + wonText(r.transferTax) + '\n' +
      '· 총 세금: ' + wonText(r.totalTax) + '\n' +
      '· 세후 실현손익: ' + signedWonText(r.netProfit) +
      (r.dividend > 0 ? '\n· 배당소득세 15.4%: ' + wonText(r.dividendTax) + ' (세후 ' + wonText(r.dividendNet) + ')' : '');

    lastCard = {
      title: '국내주식 양도소득세 · 증권거래세',
      subtitle: cond,
      headline: {
        label: '세후 실현손익',
        value: signedWonText(r.netProfit),
        sub: '양도차익 ' + wonText(r.gain) + ' · 총 세금 ' + wonText(r.totalTax)
      },
      rows: [
        { label: '양도차익', value: wonText(r.gain) },
        { label: '과세표준', value: r.exempt ? '—' : wonText(r.taxBase) },
        { label: '적용 세율', value: r.rateLabel },
        { label: '양도소득세', value: wonText(r.capitalTax) },
        { label: '증권거래세', value: wonText(r.transferTax) },
        { label: '총 세금', value: wonText(r.totalTax) }
      ],
      notes: [
        '소득세법 제94조·제104조(2026.7.1 시행), 시행령 제157조(2026.12.3 시행) 기준 — 대주주는 직전 사업연도 종료일 종목당 시가총액 50억 원 이상 또는 코스피 1%·코스닥 2%·코넥스 4% 이상.',
        '증권거래세 2026년: 코스피 0.20%(거래세 0.05% + 농특세 0.15%)·코스닥 0.20%·코넥스 0.10%·비상장 0.35%, ETF 면제. 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('sg-form');
    if (!form) return;

    UI.bindNumberInput($('sg-buy'), render);
    UI.bindNumberInput($('sg-sell'), render);
    UI.bindNumberInput($('sg-exp'), render);
    UI.bindNumberInput($('sg-basis'), render);
    UI.bindNumberInput($('sg-div'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'capital-gains-stock.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-stock-gain-' + SHARE.stamp() + '.png'; },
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
