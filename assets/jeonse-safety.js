/* =========================================================
   전세사기 위험도 · 전세보증보험료 셀프 체크 (jeonse-safety.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.jeonseSafetyCalc 하나로만 합니다.
   입력값 → 위험도 등급·전세가율·HUG 126%/90% 한도 판정·HUG·HF·SGI 예상 보증료, 결과 카드·공유.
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

  /* ---------- 입력 읽기 ---------- */
  function currentGuarantor() {
    if (isChecked('js-g-hf')) return 'hf';
    if (isChecked('js-g-sgi')) return 'sgi';
    return 'hug';
  }

  function readInput() {
    return {
      marketPrice: val('js-market'),
      announced: val('js-announced'),
      deposit: val('js-deposit'),
      senior: val('js-senior'),
      houseType: selected('js-type'),
      region: selected('js-region'),
      guarantor: currentGuarantor(),
      years: val('js-years'),
      social: selected('js-social'),
      hfPref: isChecked('js-hfpref'),
      econtract: isChecked('js-econtract'),
      mobile: isChecked('js-mobile'),
      lumpsum: isChecked('js-lumpsum'),
      taxDelinq: isChecked('js-tax'),
      trust: isChecked('js-trust'),
      illegal: isChecked('js-illegal'),
      seizure: isChecked('js-seizure'),
      ownerMismatch: isChecked('js-owner'),
      moveIn: isChecked('js-movein'),
      fixDate: isChecked('js-fixdate'),
      brokerSeal: isChecked('js-broker'),
      contractYear: isChecked('js-term')
    };
  }

  function yn(b) { return b ? '1' : '0'; }

  function contextParams() {
    return {
      market: String(val('js-market')),
      announced: String(val('js-announced')),
      deposit: String(val('js-deposit')),
      senior: String(val('js-senior')),
      type: selected('js-type'),
      region: selected('js-region'),
      guarantor: currentGuarantor(),
      years: String(val('js-years')),
      social: selected('js-social'),
      hfpref: yn(isChecked('js-hfpref')),
      econtract: yn(isChecked('js-econtract')),
      mobile: yn(isChecked('js-mobile')),
      lumpsum: yn(isChecked('js-lumpsum')),
      tax: yn(isChecked('js-tax')),
      trust: yn(isChecked('js-trust')),
      illegal: yn(isChecked('js-illegal')),
      seizure: yn(isChecked('js-seizure')),
      owner: yn(isChecked('js-owner')),
      movein: yn(isChecked('js-movein')),
      fixdate: yn(isChecked('js-fixdate')),
      broker: yn(isChecked('js-broker')),
      term: yn(isChecked('js-term'))
    };
  }

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  var GUARANTOR_IDS = ['js-g-hug', 'js-g-hf', 'js-g-sgi'];

  function applyBool(q, key, id) {
    if (q[key] != null && q[key] !== '' && $(id)) {
      var s = String(q[key]);
      $(id).checked = !(s === '0' || s === 'no' || s === 'false');
      return true;
    }
    return false;
  }

  function applyParams(q) {
    var applied = false;
    if (q.market != null && q.market !== '') { var v = UI.parse(q.market); if (v >= 0) { $('js-market').value = UI.won(v); applied = true; } }
    if (q.announced != null && q.announced !== '') { var v2 = UI.parse(q.announced); if (v2 >= 0) { $('js-announced').value = UI.won(v2); applied = true; } }
    if (q.deposit != null && q.deposit !== '') { var v3 = UI.parse(q.deposit); if (v3 >= 0) { $('js-deposit').value = UI.won(v3); applied = true; } }
    if (q.senior != null && q.senior !== '') { var v4 = UI.parse(q.senior); if (v4 >= 0) { $('js-senior').value = UI.won(v4); applied = true; } }
    if (q.type != null && ['apartment', 'villa', 'officetel', 'house'].indexOf(String(q.type)) >= 0) { $('js-type').value = String(q.type); applied = true; }
    if (q.region === 'metro' || q.region === 'local') { $('js-region').value = q.region; applied = true; }
    if (q.guarantor != null && ['hug', 'hf', 'sgi'].indexOf(String(q.guarantor)) >= 0) {
      checkOnly(GUARANTOR_IDS, 'js-g-' + String(q.guarantor));
      applied = true;
    }
    if (q.years === '1' || q.years === '2') { $('js-years').value = q.years; applied = true; }
    if (q.social != null && ['none', '40', '60'].indexOf(String(q.social)) >= 0) { $('js-social').value = String(q.social); applied = true; }
    [['hfpref', 'js-hfpref'], ['econtract', 'js-econtract'], ['mobile', 'js-mobile'], ['lumpsum', 'js-lumpsum'],
      ['tax', 'js-tax'], ['trust', 'js-trust'], ['illegal', 'js-illegal'], ['seizure', 'js-seizure'],
      ['owner', 'js-owner'], ['movein', 'js-movein'], ['fixdate', 'js-fixdate'], ['broker', 'js-broker'],
      ['term', 'js-term']].forEach(function (pair) {
      if (applyBool(q, pair[0], pair[1])) applied = true;
    });
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.deposit = lastInput.deposit;
      out.region = lastInput.region;
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 2 : d); }
  function ratioText(n) { return (Math.round(n * 10) / 10) + '%'; }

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

  function setGradeBadge(r) {
    var el = $('out-js-grade');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r.valid) {
        if (r.grade === 'danger') el.classList.add('badge--over');
        else if (r.grade === 'caution') el.classList.add('badge--warn');
        else el.classList.add('badge--safe');
      }
    }
    el.textContent = r.valid ? r.gradeLabel : '—';
  }

  function stateLabel(st) {
    if (st === 'pass') return '통과';
    if (st === 'fail') return '미달';
    if (st === 'warn') return '확인';
    return '모름';
  }

  function stateStyle(st) {
    if (st === 'pass') return 'color:var(--good,#15803d);font-weight:700';
    if (st === 'fail') return 'color:var(--warn,#b45309);font-weight:700';
    if (st === 'warn') return 'font-weight:700';
    return 'color:var(--muted,#6b7280)';
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    var c = lastInput;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.houseTypeLabel + ' · ' + r.regionLabel +
      ' · 시세 ' + wonText(r.marketPrice) + (r.announced > 0 ? ' · 공시가 ' + wonText(r.announced) : '') +
      ' · 보증금 ' + wonText(r.deposit) + ' · 선순위 ' + wonText(r.senior) + ' · ' + r.years + '년 계약';

    lastSummary =
      '[세후지갑 전세 안전 체크]\n' +
      '조건: ' + cond + '\n' +
      '· 위험도: ' + r.gradeLabel + ' (' + r.score + '점)\n' +
      '· 전세가율 ' + ratioText(r.jeonseRatioPct) + ' · (보증금+선순위)/시세 ' + ratioText(r.totalRatioPct) + '\n' +
      '· HUG 보증한도 ' + wonText(r.hugLimit) + ' · 공시가×126% ' + (r.hug126Limit > 0 ? wonText(r.hug126Limit) : '공시가 미입력') +
      (r.hug126Pass === null ? '' : (r.hug126Pass ? ' (충족)' : ' (초과)')) + '\n' +
      '· ' + r.selected.label + ': 연 ' + pctText(r.selected.ratePct, 3) + ' · 예상 보증료 ' + wonText(r.selected.premium) +
      ' (' + (r.selected.eligible ? '가입 요건 충족' : '가입 요건 미달') + ')';

    lastCard = {
      title: '전세 안전 · 보증보험료 체크',
      subtitle: cond,
      headline: {
        label: r.selected.label + ' 예상 보증료 (' + r.years + '년)',
        value: wonText(r.selected.premium),
        sub: '위험도 ' + r.gradeLabel + ' · 전세가율 ' + ratioText(r.jeonseRatioPct) + ' · 연 ' + pctText(r.selected.ratePct, 3)
      },
      rows: [
        { label: '위험도', value: r.gradeLabel + ' (' + r.score + '점)' },
        { label: '전세가율', value: ratioText(r.jeonseRatioPct) },
        { label: '(보증금+선순위)/시세', value: ratioText(r.totalRatioPct) },
        { label: 'HUG 보증한도', value: wonText(r.hugLimit) },
        { label: '공시가×126% 한도', value: r.hug126Limit > 0 ? wonText(r.hug126Limit) : '공시가 미입력' },
        { label: '예상 보증료율 (연)', value: pctText(r.selected.ratePct, 3) },
        { label: '예상 보증료', value: wonText(r.selected.premium) },
        { label: '가입 가능', value: r.selected.eligible ? '요건 충족' : '요건 미달' }
      ],
      notes: [
        'HUG 전세반환보증 보증료율은 2025.3.31 신청분부터 적용되는 요율(보증금 구간·아파트 여부·부채비율 70/80%)과 2026.12 기준 HF·SGI 요율로 계산한 참고값입니다.',
        '실제 가입 여부와 보증료는 기관 심사(감정평가·타 전세계약·우대 증빙)에 따라 달라질 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function render() {
    var input = readInput();
    var r = Calc.jeonseSafetyCalc(input);
    last = r;
    lastInput = input;

    setGradeBadge(r);
    UI.text('out-js-premium-label', r.selected.label + ' 예상 보증료 (' + r.years + '년)');

    if (!r.valid) {
      UI.text('out-js-premium', '—');
      UI.text('out-js-premium-sub', '전세보증금과 주택 시세(또는 공시가격)를 입력하면 위험도와 예상 보증료를 계산합니다.');
      UI.text('out-js-score', '—');
      UI.text('out-js-ratio', '—');
      UI.text('out-js-total-ratio', '—');
      UI.text('out-js-hug-limit', '—');
      UI.text('out-js-hug126', '—');
      UI.text('out-js-rate', '—');
      UI.html('js-check-body', '');
      UI.html('js-compare-body', '');
      UI.html('js-reason-body', '');
      UI.text('js-note', '전세보증금·시세·선순위 채권과 체크리스트를 넣으면 HUG 126% 기준, 위험도 등급, HUG·HF·SGI 예상 보증료를 보여줍니다.');
      listWarnings('js-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-js-premium', wonText(r.selected.premium));
    UI.text('out-js-premium-sub',
      '연 보증료율 ' + pctText(r.selected.ratePct, 3) + ' (기본 ' + pctText(r.selected.baseRatePct, 3) + ')' +
      ' · ' + (r.selected.eligible ? '가입 요건 충족' : '가입 요건 미달 — ' + r.selected.reasons[0]) +
      (r.hugDiscountPct !== 0 ? ' · 할인 반영 ' + r.hugDiscountPct + '%' : ''));
    UI.text('out-js-score', r.score + '점 · 위험 신호 ' + r.reasons.length + '개');
    UI.text('out-js-ratio', ratioText(r.jeonseRatioPct));
    UI.text('out-js-total-ratio', ratioText(r.totalRatioPct));
    UI.text('out-js-hug-limit', wonText(r.hugLimit));
    UI.text('out-js-hug126', r.hug126Limit > 0 ? wonText(r.hug126Limit) : '공시가 미입력');
    UI.text('out-js-rate', pctText(r.selected.ratePct, 3));

    var checkRows = r.checks.map(function (c) {
      return '<tr><td>' + UI.escape(c.group) + '</td><td>' + UI.escape(c.label) + '</td><td>' + UI.escape(c.detail) +
        '</td><td style="' + stateStyle(c.state) + '">' + UI.escape(stateLabel(c.state)) + '</td></tr>';
    }).join('');
    UI.html('js-check-body', checkRows);

    var compareRows = r.guarantee.map(function (g) {
      var cls = g.key === r.guarantor ? ' class="is-highlight"' : '';
      var note = g.eligible ? g.note : (g.reasons.length ? '미달 사유: ' + g.reasons[0] : g.note);
      return '<tr' + cls + '><td>' + UI.escape(g.label) + '</td><td>' + pctText(g.ratePct, 3) +
        '</td><td>' + UI.escape(wonText(g.premium)) + '</td><td>' +
        (g.eligible ? '가능' : '요건 미달') + '</td><td>' + UI.escape(note) + '</td></tr>';
    }).join('');
    UI.html('js-compare-body', compareRows);

    var reasonRows = r.reasons.length
      ? r.reasons.map(function (x) {
        return '<li><strong>+' + x.points + '점</strong> ' + UI.escape(x.text) + '</li>';
      }).join('')
      : '<li>감점 요인이 없습니다. 전세가율 70% 미만이고 HUG 126%·90% 한도와 체크리스트를 모두 충족합니다.</li>';
    UI.html('js-reason-body', reasonRows);

    var noteParts = [];
    noteParts.push('전세가율 ' + ratioText(r.jeonseRatioPct) + '(보증금 ÷ 시세), (보증금+선순위)/시세 ' + ratioText(r.totalRatioPct) + '입니다.');
    noteParts.push('HUG·HF가 보는 주택가격은 ' + wonText(r.recognizedPrice) +
      (r.houseType === 'apartment' || r.houseType === 'officetel' ? ' (시세·KB시세 기준)' : ' (공시가격×140%)') +
      '이고, 여기의 90%에서 선순위채권을 뺀 ' + wonText(r.hugLimit) + '이 보증한도입니다.');
    noteParts.push('HUG 부채비율은 (보증금+선순위) ÷ (주택가격×90%) = ' + ratioText(r.debtRatioPct) + '로 ' +
      (r.debtRatioPct <= 70 ? '70% 이하(0.097~0.132%)' : (r.debtRatioPct <= 80 ? '70% 초과~80% 이하' : '80% 초과')) + ' 구간 요율을 적용했습니다.');
    if (r.hugSurcharge) noteParts.push('선순위채권이 주택가액의 50%를 넘어 HUG 보증료에 10% 할증이 붙습니다.');
    noteParts.push('보증료 = 보증금 × 연 보증료율 × 계약일수(' + r.days + '일) ÷ 365.');
    UI.text('js-note', noteParts.join(' '));
    listWarnings('js-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('js-form')) return;

    ['js-market', 'js-announced', 'js-deposit', 'js-senior'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    var form = $('js-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['js-type', 'js-region', 'js-years', 'js-social'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'jeonse-safety.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-jeonse-safety-' + SHARE.stamp() + '.png'; },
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
