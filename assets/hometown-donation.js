/* =========================================================
   고향사랑기부제 세액공제·답례품 (hometown-donation.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.hometownDonationCalc 로만 합니다.
   - 조세특례제한법 제58조: 10만 원 이하 100%, 10만~20만 원 44%, 20만 원 초과 16.5%(지방소득세 포함)
   - 2027.1.1. 시행 개정(법률 제22152호, 2026.12.22. 공포): 지방우대권역 1·2권역 44%/16.5%,
     3권역 55%/16.5%, 4권역 55%/27.5%(지방소득세 10% 감면 포함, 연장 전제)
   - 특별재난지역 선포일부터 3개월 이내 기부: 20만 원 초과분 33%
   - 1인 연간 한도 2,000만 원, 답례품·포인트 30% 한도
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;
  var REGIONS = ['12', '3', '4'];

  function currentRegion() {
    if (isChecked('hd-region-3')) return '3';
    if (isChecked('hd-region-4')) return '4';
    return '12';
  }

  function currentInput() {
    return {
      year: isChecked('hd-year-2027') ? '2027' : '2026',
      region: currentRegion(),
      disaster: isChecked('hd-disaster'),
      amount: val('hd-amount'),
      taxDue: val('hd-taxdue')
    };
  }

  function contextParams() {
    var inp = currentInput();
    return {
      year: inp.year,
      region: inp.region,
      disaster: inp.disaster ? '1' : '0',
      amount: String(Math.round(inp.amount)),
      taxdue: inp.taxDue > 0 ? String(Math.round(inp.taxDue)) : ''
    };
  }

  function setRadio(yesId, noId, on) {
    if ($(yesId)) $(yesId).checked = !!on;
    if ($(noId)) $(noId).checked = !on;
  }

  function applyParams(q) {
    var applied = false;
    if (q.year === '2026' || q.year === '2027') {
      if ($('hd-year-2026')) $('hd-year-2026').checked = (q.year === '2026');
      if ($('hd-year-2027')) $('hd-year-2027').checked = (q.year === '2027');
      applied = true;
    }
    if (q.region && REGIONS.indexOf(String(q.region)) >= 0) {
      var rg = String(q.region);
      if ($('hd-region-12')) $('hd-region-12').checked = rg === '12';
      if ($('hd-region-3')) $('hd-region-3').checked = rg === '3';
      if ($('hd-region-4')) $('hd-region-4').checked = rg === '4';
      applied = true;
    }
    if (q.disaster === '1' || q.disaster === '0') {
      if ($('hd-disaster')) $('hd-disaster').checked = q.disaster === '1';
      applied = true;
    }
    if (q.amount != null && q.amount !== '') {
      var a = UI.parse(q.amount);
      if (isFinite(a) && a >= 0 && $('hd-amount')) { $('hd-amount').value = UI.won(a); applied = true; }
    }
    if (q.taxdue != null) {
      if (q.taxdue === '') { if ($('hd-taxdue')) $('hd-taxdue').value = ''; applied = true; }
      else {
        var t = UI.parse(q.taxdue);
        if (isFinite(t) && t >= 0 && $('hd-taxdue')) { $('hd-taxdue').value = t > 0 ? UI.won(t) : ''; applied = true; }
      }
    }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }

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
      if (r && r.valid) el.classList.add(r.verdictKey === 'warn' ? 'badge--warn' : 'badge--safe');
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function breakdownRows(r) {
    var c = r.credit;
    var out = [];
    out.push('<tr><td>10만 원 이하</td><td>' + wonText(c.seg1) + '</td><td>' + c.rate1Pct + '%</td><td class="is-highlight">' + wonText(c.c1) + '</td></tr>');
    out.push('<tr><td>10만 원 초과 ~ 20만 원</td><td>' + wonText(c.seg2) + '</td><td>' + c.rate2Pct + '%</td><td>' + wonText(c.c2) + '</td></tr>');
    out.push('<tr><td>20만 원 초과' + (r.disaster ? ' (특별재난지역 33%)' : '') + '</td><td>' + wonText(c.seg3) + '</td><td>' + c.rate3Pct + '%</td><td>' + wonText(c.c3) + '</td></tr>');
    out.push('<tr class="is-highlight"><td>세액공제 합계 (지방소득세 포함)</td><td>' + wonText(r.amount) + '</td><td>—</td><td>' + wonText(c.total) + '</td></tr>');
    out.push('<tr><td>└ 소득세 (국세)</td><td>—</td><td>—</td><td>' + wonText(r.national) + '</td></tr>');
    out.push('<tr><td>└ 지방소득세</td><td>—</td><td>—</td><td>' + wonText(r.local) + '</td></tr>');
    return out.join('');
  }

  function comparisonRows(r) {
    var out = [];
    for (var i = 0; i < r.comparison.length; i++) {
      var c = r.comparison[i];
      out.push('<tr' + (c.active ? ' class="is-highlight"' : '') + '><td>' + UI.escape(c.label) + (c.active ? ' (선택)' : '') + '</td><td>' +
        wonText(c.total) + '</td><td>' + wonText(c.gift) + '</td><td>' + wonText(c.benefit) + '</td></tr>');
    }
    return out.join('');
  }

  function amountRows(r) {
    var out = [];
    for (var i = 0; i < r.table.length; i++) {
      var t = r.table[i];
      out.push('<tr' + (t.isCurrent ? ' class="is-highlight"' : '') + '><td>' + wonText(t.amount) + (t.isCurrent ? ' (입력)' : '') + '</td><td>' +
        wonText(t.y2026) + '</td><td>' + wonText(t.y2027_12) + '</td><td>' + wonText(t.y2027_3) + '</td><td>' + wonText(t.y2027_4) + '</td></tr>');
    }
    return out.join('');
  }

  function render() {
    var r = Calc.hometownDonationCalc(currentInput());
    last = r;
    setBadge('out-hd-verdict', r);
    if (!r.valid) {
      UI.text('out-hd-hero', '0원');
      UI.text('out-hd-hero-sub', '기부금을 입력하면 예상 세액공제와 답례품 한도를 계산합니다.');
      UI.text('out-hd-credit', '0원');
      UI.text('out-hd-national', '0원');
      UI.text('out-hd-local', '0원');
      UI.text('out-hd-gift', '0원');
      UI.text('out-hd-benefit', '0원');
      UI.text('out-hd-applied', '0원');
      UI.text('out-hd-rate2', '—');
      UI.text('out-hd-rate3', '—');
      UI.html('hd-calc-body', '<tr><td colspan="4">기부금을 입력하면 구간별 세액공제가 표시됩니다.</td></tr>');
      UI.html('hd-comp-body', comparisonRows(r));
      UI.html('hd-amount-body', amountRows(r));
      listWarnings('hd-warning', r.warnings);
      UI.text('hd-note', r.yearLabel + ' 기준 · 1인 연간 기부 한도 2,000만 원 · 답례품은 기부금의 30% 이내');
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }
    var c = r.credit;
    UI.text('out-hd-hero', wonText(r.applied));
    UI.text('out-hd-hero-sub', r.yearLabel + ' · ' + r.regionLabel + (r.disaster ? ' · 특별재난지역' : '') +
      ' · 기부금 ' + wonText(r.amount) + ' → 세액공제 ' + wonText(c.total) + (r.limitedByTax ? ' (산출세액 한도 적용)' : ''));
    UI.text('out-hd-credit', wonText(c.total));
    UI.text('out-hd-national', wonText(r.national));
    UI.text('out-hd-local', wonText(r.local));
    UI.text('out-hd-gift', wonText(r.replyGift));
    UI.text('out-hd-benefit', wonText(r.totalBenefit));
    UI.text('out-hd-applied', wonText(r.applied));
    UI.text('out-hd-rate2', c.rate2Pct + '%');
    UI.text('out-hd-rate3', c.rate3Pct + '%');
    UI.html('hd-calc-body', breakdownRows(r));
    UI.html('hd-comp-body', comparisonRows(r));
    UI.html('hd-amount-body', amountRows(r));
    listWarnings('hd-warning', r.warnings);
    UI.text('hd-note', r.yearLabel + ' 기준 · 1인 연간 기부 한도 2,000만 원 · 답례품은 기부금의 30% 이내(포인트 유효기간 5년) · 주민등록 주소지가 아닌 다른 지자체에만 기부 가능(개인만).');
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var c = r.credit;
    var cond = r.yearLabel + ' · ' + r.regionLabel + (r.disaster ? ' · 특별재난지역' : '') + ' · 기부금 ' + wonText(r.amount);
    lastSummary =
      '[세후지갑 고향사랑기부제 세액공제]\n' +
      '조건: ' + cond + '\n' +
      '· 세액공제 합계(지방소득세 포함): ' + wonText(c.total) + '\n' +
      '  10만 원 이하 ' + wonText(c.c1) + ' + 10만~20만 ' + wonText(c.c2) + (c.rate2Pct !== 100 ? ' (' + c.rate2Pct + '%)' : '') +
      ' + 20만 초과 ' + wonText(c.c3) + ' (' + c.rate3Pct + '%)\n' +
      '· 소득세: ' + wonText(r.national) + ' / 지방소득세: ' + wonText(r.local) + '\n' +
      '· 실제 공제(산출세액 한도): ' + wonText(r.applied) + '\n' +
      '· 답례품 한도(30%): ' + wonText(r.replyGift) + '\n' +
      '· 공제 + 답례품 합계: ' + wonText(r.totalBenefit);
    lastCard = {
      title: '고향사랑기부제 세액공제',
      subtitle: cond,
      headline: { label: '예상 세액공제 (지방소득세 포함)', value: wonText(c.total),
        sub: '기부금 ' + wonText(r.amount) + ' · 답례품 최대 ' + wonText(r.replyGift) + ' · 합계 혜택 ' + wonText(r.totalBenefit) },
      rows: [
        { label: '10만 원 이하 100%', value: wonText(c.c1) },
        { label: '10만~20만 구간 ' + c.rate2Pct + '%', value: wonText(c.c2) },
        { label: '20만 원 초과 ' + c.rate3Pct + '%', value: wonText(c.c3) },
        { label: '소득세 / 지방소득세', value: wonText(r.national) + ' / ' + wonText(r.local) },
        { label: '답례품 한도 (30%)', value: wonText(r.replyGift) },
        { label: '합계 혜택', value: wonText(r.totalBenefit) }
      ],
      notes: [
        r.yearLabel + ' 조세특례제한법 제58조 기준. 1인 연간 2,000만 원 한도, 답례품·포인트는 기부금의 30% 이내.',
        r.year === '2027' ? '2027년 3·4권역 우대 공제율은 지방소득세 10% 감면 연장 전제이며, 권역 명단은 시행령 확정 전입니다.' : '2027년부터는 기부 지역 권역에 따라 10만 원 초과분 공제율이 달라집니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('hd-form');
    if (!form) return;

    if ($('hd-amount')) UI.bindNumberInput($('hd-amount'), render);
    if ($('hd-taxdue')) UI.bindNumberInput($('hd-taxdue'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['hd-year-2026', 'hd-year-2027', 'hd-region-12', 'hd-region-3', 'hd-region-4', 'hd-disaster'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'hometown-donation.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-hometown-donation-' + SHARE.stamp() + '.png'; },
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
