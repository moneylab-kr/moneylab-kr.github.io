/* =========================================================
   기준 중위소득 · 복지 지원금 자격 간편 체크 (median-income.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.medianIncomeCalc 하나로만 합니다.
   2026년: 보건복지부 고시 제2025-135호 / 2027년: 제2026-157호(6.70% 인상)
   생계급여 32% · 의료급여 40% · 주거급여 48% · 교육급여 50% · 차상위 50%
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

  /* ---------- 입력 읽기 ---------- */
  function currentYear() { return isChecked('mi-year-2026') ? '2026' : '2027'; }

  function readInput() {
    return {
      year: currentYear(),
      household: val('mi-household'),
      income: val('mi-income')
    };
  }

  function contextParams() {
    return {
      year: currentYear(),
      hh: String(Math.round(val('mi-household'))),
      inc: String(Math.round(val('mi-income')))
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.year === '2026' || q.year === '2027') {
      $('mi-year-2026').checked = (q.year === '2026');
      $('mi-year-2027').checked = (q.year === '2027');
      applied = true;
    }
    if (q.hh != null && q.hh !== '') {
      var h = UI.parse(q.hh);
      if (isFinite(h) && h >= 1 && h <= 10 && $('mi-household')) {
        $('mi-household').value = String(Math.round(h));
        applied = true;
      }
    }
    if (q.inc != null && q.inc !== '') {
      var v = UI.parse(q.inc);
      if (isFinite(v) && v >= 0 && v <= 100000000000 && $('mi-income')) {
        $('mi-income').value = UI.won(v);
        applied = true;
      }
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) out.income = String(last.income);
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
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

  function setVerdictBadge(r) {
    var el = $('out-mi-verdict');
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

  function buildNote(r) {
    var parts = [];
    parts.push(r.yearLabel + ' ' + r.household + '인 가구 기준 중위소득 ' + wonText(r.base) + '의 ' + ratioText(r.ratioPct) +
      '인 ' + wonText(r.income) + '입니다. ' + r.bandLabel + ' 구간입니다.');
    if (r.bandKey !== 'over' && r.nextPct != null) {
      parts.push('다음 기준(' + r.nextLabel + ' ' + r.nextPct + '%, ' + wonText(r.nextThreshold) + ')까지 ' +
        wonText(r.nextGap) + ' 남았습니다.');
    } else if (r.bandKey === 'over') {
      parts.push('중위 150% 기준(' + wonText(r.thresholds.b150) + ')을 ' + wonText(r.income - r.thresholds.b150) + ' 초과했습니다.');
    }
    parts.push('소득인정액 = 소득평가액 + 재산의 소득환산액이며, 부양의무자·재산 환산·추가 요건은 반영하지 않은 간이 체크입니다.');
    parts.push('실제 수급 여부는 복지로 모의계산이나 주민센터에서 확인하세요.');
    return parts.join(' ');
  }

  function bandStatText(r, key) {
    var t = r.thresholds[key];
    return (r.eligible[key] ? '대상 · ' : '초과 · ') + wonText(t);
  }

  /* ---------- 표 ---------- */
  function calcBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var out = [];
    out.push(row('적용 연도', r.yearLabel, r.source + (r.year === '2027' ? ' · 2027.1.1. 시행' : ' · 2026.1.1. 시행')));
    out.push(row('가구원 수', r.household + '인', r.household > 7 ? '7인 기준 + (7인−6인 차액) × ' + (r.household - 7) : '고시 가구원 수별 금액'));
    out.push(row('기준 중위소득 (100%)', wonText(r.base), r.yearLabel + ' 가구원 ' + r.household + '인 기준'));
    out.push(row('내 소득인정액', wonText(r.income), '입력값 그대로 사용'));
    out.push(row('소득인정액 비율', ratioText(r.ratioPct), wonText(r.income) + ' ÷ ' + wonText(r.base) + ' × 100', 'is-highlight'));
    out.push(row('해당 구간', r.bandLabel, r.bandPct != null ? r.bandPct + '% 기준 ' + wonText(r.bandThreshold) + ' 이하' : '150% 기준 ' + wonText(r.thresholds.b150) + ' 초과'));
    if (r.bandKey !== 'over' && r.nextPct != null) {
      out.push(row('다음 기준', r.nextLabel + ' ' + r.nextPct + '%', wonText(r.nextThreshold) + ' — ' + wonText(r.nextGap) + ' 남음'));
    }
    if (r.year === '2027') out.push(row('2026년 대비', '+' + UI.won(r.raiseAmount) + '원 (' + r.raisePct + '%)', '고시 제2026-157호 · 6.70% 인상'));
    else out.push(row('2027년 대비', '−' + UI.won(Math.abs(r.raiseAmount)) + '원 (' + Math.abs(r.raisePct) + '%)', '2027년 고시 제2026-157호 적용 시'));
    return out.join('');
  }

  function baseBodyHtml(r) {
    var out = [];
    for (var n = 1; n <= 7; n++) {
      var b26 = Calc.medianIncomeBase('2026', n);
      var b27 = Calc.medianIncomeBase('2027', n);
      var inc = b27 - b26;
      var pct = Math.round((b27 / b26 - 1) * 1000) / 10;
      var cur = n === r.household;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + n + '인' + (cur ? ' (입력)' : '') + '</td><td>' + wonText(b26) +
        '</td><td>' + wonText(b27) + '</td><td>+' + UI.won(inc) + '원</td><td>+' + pct + '%</td></tr>');
    }
    return out.join('');
  }

  function benefitBodyHtml(r) {
    var defs = [
      { key: 'basic', label: '생계급여', pct: 32 },
      { key: 'medical', label: '의료급여', pct: 40 },
      { key: 'housing', label: '주거급여', pct: 48 },
      { key: 'education', label: '교육급여', pct: 50 },
      { key: 'semi', label: '차상위계층', pct: 50 }
    ];
    var out = [];
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      var t = r.thresholds[d.key === 'semi' ? 'education' : d.key];
      var ok = !!r.eligible[d.key];
      var diff = t - r.income;
      var diffText = diff >= 0 ? '여유 ' + wonText(diff) : '초과 ' + wonText(-diff);
      out.push('<tr' + (ok ? ' class="is-highlight"' : '') + '><td>' + UI.escape(d.label) + '</td><td>' + d.pct + '%</td><td>' +
        wonText(t) + '</td><td>' + UI.escape(diffText) + '</td><td>' + (ok ? '대상' : '기준 초과') + '</td></tr>');
    }
    return out.join('');
  }

  function pctBodyHtml(r) {
    var rows = [
      { pct: 32, use: '생계급여' },
      { pct: 40, use: '의료급여' },
      { pct: 48, use: '주거급여' },
      { pct: 50, use: '교육급여·차상위계층' },
      { pct: 60, use: '국민취업지원 I유형 · 2026년 청년월세(청년가구)' },
      { pct: 100, use: '2027년 청년월세(1인 가구) · 각종 사업' },
      { pct: 150, use: '일부 지자체·복지사업' }
    ];
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var amount = Calc.medianIncomeThreshold(r.year, r.household, rows[i].pct);
      var cur = r.bandPct === rows[i].pct;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + rows[i].pct + '%' + (cur ? ' (내 구간)' : '') + '</td><td>' + rows[i].pct +
        '%</td><td>' + wonText(amount) + '</td><td>' + UI.escape(rows[i].use) + '</td></tr>');
    }
    return out.join('');
  }

  function programsBodyHtml(r) {
    var out = [];
    for (var i = 0; i < r.programs.length; i++) {
      var p = r.programs[i];
      var pctText = p.pct != null ? p.pct + '%' : '별도 기준';
      var thrText = p.threshold != null ? wonText(p.threshold) : '—';
      var statusText = p.ok === true ? '가능' : (p.ok === false ? '대상 아님' : '별도 확인');
      out.push('<tr' + (p.ok === true ? ' class="is-highlight"' : '') + '><td>' + UI.escape(p.name) + '</td><td>' + UI.escape(pctText) +
        '</td><td>' + UI.escape(thrText) + '</td><td>' + statusText + '</td><td>' + UI.escape(p.desc) + '</td></tr>');
    }
    return out.join('');
  }

  function clearOutputs() {
    ['out-mi-hero', 'out-mi-hero-sub', 'out-mi-base', 'out-mi-ratio', 'out-mi-income', 'out-mi-raise',
      'out-mi-basic', 'out-mi-medical', 'out-mi-housing', 'out-mi-education', 'out-mi-next'].forEach(function (id) { UI.text(id, '—'); });
    UI.html('mi-calc-body', '');
    UI.html('mi-base-body', '');
    UI.html('mi-benefit-body', '');
    UI.html('mi-pct-body', '');
    UI.html('mi-programs-body', '');
  }

  function render() {
    var input = readInput();
    var r = Calc.medianIncomeCalc(input);
    last = r;
    setVerdictBadge(r);

    if (!r.valid) {
      clearOutputs();
      UI.text('mi-note', '월 소득인정액(가구 합산)을 입력하면 기준 중위소득 대비 비율과 복지 급여 구간을 계산합니다.');
      listWarnings('mi-warning', ['소득인정액이 0원입니다. 금액을 입력하세요.']);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-mi-hero', ratioText(r.ratioPct));
    UI.text('out-mi-hero-sub', r.yearLabel + ' ' + r.household + '인 가구 기준 중위소득 ' + wonText(r.base) + '의 ' +
      ratioText(r.ratioPct) + ' · 월 소득인정액 ' + wonText(r.income));
    UI.text('out-mi-base', wonText(r.base));
    UI.text('out-mi-ratio', ratioText(r.ratioPct));
    UI.text('out-mi-income', wonText(r.income));
    if (r.year === '2027') UI.text('out-mi-raise', '2026년 대비 +' + UI.won(r.raiseAmount) + '원 (' + r.raisePct + '%)');
    else UI.text('out-mi-raise', '2027년 대비 −' + UI.won(Math.abs(r.raiseAmount)) + '원 (' + Math.abs(r.raisePct) + '%)');
    UI.text('out-mi-basic', bandStatText(r, 'basic'));
    UI.text('out-mi-medical', bandStatText(r, 'medical'));
    UI.text('out-mi-housing', bandStatText(r, 'housing'));
    UI.text('out-mi-education', bandStatText(r, 'education'));
    if (r.bandKey === 'over') UI.text('out-mi-next', '150% 초과');
    else UI.text('out-mi-next', wonText(r.nextGap) + ' · ' + r.nextPct + '% ' + r.nextLabel + '까지');

    UI.html('mi-calc-body', calcBodyHtml(r));
    UI.html('mi-base-body', baseBodyHtml(r));
    UI.html('mi-benefit-body', benefitBodyHtml(r));
    UI.html('mi-pct-body', pctBodyHtml(r));
    UI.html('mi-programs-body', programsBodyHtml(r));
    UI.text('mi-note', buildNote(r));
    listWarnings('mi-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.yearLabel + ' ' + r.household + '인 가구 · 소득인정액 ' + wonText(r.income);
    lastSummary =
      '[세후지갑 기준 중위소득 자격 체크]\n' +
      '조건: ' + cond + '\n' +
      '· 기준 중위소득(100%): ' + wonText(r.base) + '\n' +
      '· 소득인정액 비율: ' + ratioText(r.ratioPct) + '\n' +
      '· 구간: ' + r.bandLabel + '\n' +
      '· 생계급여(32%): ' + wonText(r.thresholds.basic) + (r.eligible.basic ? ' 이하' : ' 초과') + '\n' +
      '· 의료급여(40%): ' + wonText(r.thresholds.medical) + (r.eligible.medical ? ' 이하' : ' 초과') + '\n' +
      '· 주거급여(48%): ' + wonText(r.thresholds.housing) + (r.eligible.housing ? ' 이하' : ' 초과') + '\n' +
      '· 교육급여(50%): ' + wonText(r.thresholds.education) + (r.eligible.education ? ' 이하' : ' 초과') +
      (r.bandKey !== 'over' && r.nextPct != null ? '\n· 다음 기준까지: ' + wonText(r.nextGap) + ' (' + r.nextPct + '% ' + r.nextLabel + ')' : '');

    lastCard = {
      title: '기준 중위소득 · 복지 자격 체크',
      subtitle: cond,
      headline: {
        label: '기준 중위소득 대비 소득인정액 비율',
        value: ratioText(r.ratioPct),
        sub: r.bandLabel + ' · 기준 중위소득 ' + wonText(r.base)
      },
      rows: [
        { label: '기준 중위소득 (100%)', value: wonText(r.base) },
        { label: '내 소득인정액', value: wonText(r.income) },
        { label: '생계급여 (32%)', value: wonText(r.thresholds.basic) },
        { label: '의료급여 (40%)', value: wonText(r.thresholds.medical) },
        { label: '주거급여 (48%)', value: wonText(r.thresholds.housing) },
        { label: '교육급여 (50%)', value: wonText(r.thresholds.education) }
      ],
      notes: [
        (r.year === '2027' ? '2027년 기준 중위소득 — 보건복지부 고시 제2026-157호(2027.1.1. 시행, 6.70% 인상).'
          : '2026년 기준 중위소득 — 보건복지부 고시 제2025-135호(2026.1.1. 시행).'),
        '생계급여 32% · 의료급여 40% · 주거급여 48% · 교육급여 50% · 차상위계층 50%. 입력한 금액을 소득인정액으로 본 간이 체크입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('mi-form');
    if (!form) return;

    UI.bindNumberInput($('mi-household'), render);
    UI.bindNumberInput($('mi-income'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['mi-year-2027', 'mi-year-2026'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'median-income.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-median-income-' + SHARE.stamp() + '.png'; },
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
