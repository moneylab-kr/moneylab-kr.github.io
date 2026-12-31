/* =========================================================
   실업급여(구직급여) 계산기 2026·2027 (unemployment-benefit.html) — 35차
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.unemploymentBenefitCalc 로만 합니다.
   - 고용보험법 제45조·제46조: 기초일액(1일 평균임금)의 60%, 최저구직급여일액(하한)은 최저임금 × 1일 소정근로시간 × 80%
   - 2026년 이직: 최저임금 10,320원 → 하한 66,048원(8시간) · 상한 68,100원(기초일액 113,500원 × 60%)
   - 2027년 이직: 최저임금 10,700원(고용노동부 고시 제2026-60호) → 하한 68,480원(8시간)
     · 상한 70,568원 = 고용보험법 시행령 제68조제1항(대통령령 제37052호, 2026-12-31 공포 · 2027-01-01 시행)
       산식 최저임금 × 8시간 × 1.374 = 117,614.4원(기초일액 상한) × 60% = 70,568.64원 → 원 미만 절사 70,568원
   - 소정급여일수: 이직일 현재 만 나이(50세 이상·장애인)와 피보험기간 → 120~270일 (고용보험법 별표 1)
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function strVal(id) { return $(id) ? String($(id).value == null ? '' : $(id).value) : ''; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var PRESET_BUTTONS = [
    ['ub-preset-2027', 'y2027'],
    ['ub-preset-2026', 'y2026'],
    ['ub-preset-senior', 'senior'],
    ['ub-preset-part', 'part']
  ];

  function validYear(v) { return String(v) === '2026' ? '2026' : '2027'; }
  function validAge(v) { return v === 'senior' ? 'senior' : 'under50'; }
  function validBand(v) {
    var keys = ['lt1', '1to3', '3to5', '5to10', 'ge10'];
    for (var i = 0; i < keys.length; i++) { if (keys[i] === v) return v; }
    return '1to3';
  }
  function validHours(v) {
    var h = Math.round(UI.parse(String(v == null ? '' : v)));
    if (!isFinite(h) || h < 1) return '8';
    if (h > 8) h = 8;
    return String(h);
  }

  function currentInput() {
    return {
      year: strVal('ub-year'),
      senior: strVal('ub-age') === 'senior',
      band: strVal('ub-band'),
      hours: strVal('ub-hours'),
      monthlyWage: val('ub-wage')
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      y: validYear(i.year),
      age: validAge(strVal('ub-age')),
      band: validBand(i.band),
      hours: validHours(i.hours),
      wage: String(Math.round(i.monthlyWage))
    };
  }

  function setNum(id, v) { if ($(id) && isFinite(v) && v >= 0) $(id).value = UI.won(v); }

  function applyParams(q) {
    var applied = false;
    if (q.y != null && q.y !== '') {
      var y = String(Math.round(UI.parse(q.y)));
      if (y === '2026' || y === '2027') { if ($('ub-year')) $('ub-year').value = y; applied = true; }
    }
    if (q.age === 'under50' || q.age === 'senior') { if ($('ub-age')) $('ub-age').value = q.age; applied = true; }
    if (q.band != null && q.band !== '') {
      if ($('ub-band')) { $('ub-band').value = validBand(String(q.band)); applied = true; }
    }
    if (q.hours != null && q.hours !== '') {
      var h = validHours(q.hours);
      if ($('ub-hours')) { $('ub-hours').value = h; applied = true; }
    }
    if (q.wage != null && q.wage !== '') {
      var w = UI.parse(q.wage);
      if (isFinite(w) && w >= 0) { setNum('ub-wage', w); applied = true; }
    }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function signedWon(n) { return (n > 0 ? '+' : (n < 0 ? '−' : '')) + UI.won(Math.abs(n)) + '원'; }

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
        el.classList.add(r.applied === 'base' ? 'badge--warn' : (r.applied === 'upper' ? 'badge--warn' : 'badge--safe'));
      }
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function heroLabelOf(r) {
    if (!r.valid) return '1일 구직급여액';
    return '1일 구직급여액 (' + r.year + '년 이직 · ' + r.appliedLabel + ')';
  }

  function heroValueOf(r) {
    return r.valid ? wonText(r.daily) : '—';
  }

  function heroSubOf(r) {
    if (!r.valid) return '퇴직 전 3개월 월 평균임금(세전)을 입력하면 바로 계산합니다.';
    return '소정급여일수 ' + r.days + '일 · 월(30일) 환산 ' + wonText(r.monthly30) + ' · 총 예상 수급액 ' + wonText(r.total);
  }

  function appliedTextOf(r) {
    if (r.applied === 'lower') return '하한액 적용';
    if (r.applied === 'upper') return '상한액 적용';
    return '평균임금 60%';
  }

  function compareRows(r) {
    var out = [], rows;
    if (!r.valid) return '';
    rows = [
      ['최저임금 (시간급)', wonText(10320), wonText(10700), signedWon(380)],
      ['1일 하한액 (8시간)', wonText(r.lowerDaily2026), wonText(r.lowerDaily2027), signedWon(r.lowerDaily2027 - r.lowerDaily2026)],
      ['1일 상한액', wonText(r.upperDaily2026), wonText(r.upperDaily2027), signedWon(r.upperDaily2027 - r.upperDaily2026)],
      ['1일 구직급여 (내 조건)', wonText(r.daily2026) + ' (' + labelOf(r.applied2026) + ')', wonText(r.daily2027) + ' (' + labelOf(r.applied2027) + ')', signedWon(r.diffDaily)],
      ['월(30일) 환산', wonText(r.monthly2026), wonText(r.monthly2027), signedWon(r.diffMonthly)],
      ['총 수급액 (' + r.days + '일)', wonText(r.total2026), wonText(r.total2027), signedWon(r.diffTotal)]
    ];
    for (var i = 0; i < rows.length; i++) {
      out.push('<tr><td>' + rows[i][0] + '</td><td class="is-num">' + rows[i][1] + '</td><td class="is-num">' + rows[i][2] + '</td>' +
        '<td class="is-num">' + (rows[i][3] || '—') + '</td></tr>');
    }
    return out.join('');
  }

  function labelOf(key) {
    if (key === 'lower') return '하한';
    if (key === 'upper') return '상한';
    if (key === 'base') return '60%';
    return '—';
  }

  function wageRows(r) {
    var out = [], i, t;
    for (i = 0; i < r.wageTable.length; i++) {
      t = r.wageTable[i];
      out.push('<tr' + (t.isCurrent ? ' class="is-highlight"' : '') + '>' +
        '<td class="is-num">' + wonText(t.wage) + '</td>' +
        '<td class="is-num">' + wonText(t.daily2026) + ' (' + labelOf(t.applied2026) + ')</td>' +
        '<td class="is-num">' + wonText(t.daily2027) + ' (' + labelOf(t.applied2027) + ')</td>' +
        '<td class="is-num">' + signedWon(t.daily2027 - t.daily2026) + '</td></tr>');
    }
    return out.join('');
  }

  function hourRows(r) {
    var out = [], i, t;
    for (i = 0; i < r.hourTable.length; i++) {
      t = r.hourTable[i];
      out.push('<tr' + (t.isCurrent ? ' class="is-highlight"' : '') + '>' +
        '<td class="is-num">' + t.hours + '시간</td>' +
        '<td class="is-num">' + wonText(t.lower2026) + '</td>' +
        '<td class="is-num">' + wonText(t.lower2027) + '</td>' +
        '<td class="is-num">' + signedWon(t.lower2027 - t.lower2026) + '</td></tr>');
    }
    return out.join('');
  }

  function noteTextOf(r) {
    var basis = '근거: 고용보험법 제45조·제46조·제50조·별표 1, 고용보험법 시행령 제68조(대통령령 제37052호, 2026-12-31 공포 · 2027-01-01 시행 — 2027년 이직 상한 = 최저임금 × 8시간 × 1.374 × 60%, 원 미만 절사), 고용노동부 고시 제2026-60호(2027년 최저임금 10,700원) · 2026-12-31 기준 참고용 추정치입니다.';
    if (!r.valid) {
      return '퇴직 전 3개월 월 평균임금(세전)을 입력하면 이직일 기준 연도의 1일 구직급여·소정급여일수·총 수급액을 계산합니다. · ' + basis;
    }
    var s = '';
    s += '월 평균임금 ' + wonText(r.monthlyWage) + ' ÷ 30 = 1일 평균임금 ' + wonText(r.avgDaily) + ' × 60% = ' + wonText(r.sixtyDaily) + ' → ';
    s += r.appliedLabel + ' ' + wonText(r.daily) + ' × 소정급여일수 ' + r.days + '일(' + r.bandLabel + ' · ' + (r.senior ? '50세 이상·장애인' : '50세 미만') + ')';
    s += ' = 총 수급액 ' + wonText(r.total) + ' · 월(30일) 환산 ' + wonText(r.monthly30) + ' · 대기기간 ' + r.waitDays + '일 제외 · ';
    s += r.year === 2026
      ? '2027년 이직이면 1일 ' + wonText(r.daily2027) + '(총 ' + wonText(r.total2027) + ') · '
      : '2026년 이직이면 1일 ' + wonText(r.daily2026) + '(총 ' + wonText(r.total2026) + ') · ';
    return s + basis;
  }

  function render() {
    var r = Calc.unemploymentBenefitCalc(currentInput());
    last = r;
    setBadge('out-ub-verdict', r);
    UI.text('out-ub-hero-label', heroLabelOf(r));
    UI.text('out-ub-hero', heroValueOf(r));
    UI.text('out-ub-hero-sub', heroSubOf(r));
    UI.text('out-ub-wage', r.valid ? wonText(r.monthlyWage) : '—');
    UI.text('out-ub-avgdaily', r.valid ? wonText(r.avgDaily) : '—');
    UI.text('out-ub-sixty', r.valid ? wonText(r.sixtyDaily) : '—');
    UI.text('out-ub-lower', wonText(r.lowerDaily));
    UI.text('out-ub-upper', wonText(r.upperDaily));
    UI.text('out-ub-applied', r.valid ? appliedTextOf(r) : '—');
    UI.text('out-ub-daily', r.valid ? wonText(r.daily) : '—');
    UI.text('out-ub-days', r.days + '일');
    UI.text('out-ub-monthly', r.valid ? wonText(r.monthly30) : '—');
    UI.text('out-ub-total', r.valid ? wonText(r.total) : '—');
    UI.html('out-ub-wage-body', wageRows(r));
    UI.html('out-ub-hour-body', hourRows(r));
    UI.html('out-ub-compare-body', compareRows(r));
    UI.text('out-ub-note', noteTextOf(r));
    listWarnings('ub-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.year + '년 이직 · ' + (r.senior ? '50세 이상·장애인' : '50세 미만') + ' · ' + r.bandLabel +
      ' · 1일 ' + r.hours + '시간 · 월 평균임금 ' + wonText(r.monthlyWage);
    lastSummary =
      '[세후지갑 실업급여(구직급여)]\n' +
      '조건: ' + cond + '\n' +
      '· 1일 구직급여: ' + wonText(r.daily) + ' (' + r.appliedLabel + ' · 하한 ' + wonText(r.lowerDaily) + ' / 상한 ' + wonText(r.upperDaily) + ')\n' +
      '· 소정급여일수: ' + r.days + '일 · 월(30일) 환산 ' + wonText(r.monthly30) + '\n' +
      '· 예상 총 수급액: ' + wonText(r.total) + ' (대기기간 ' + r.waitDays + '일 제외)\n' +
      '· 2026년 이직 ' + wonText(r.daily2026) + ' / 2027년 이직 ' + wonText(r.daily2027) + ' · 차이 ' + signedWon(r.diffDaily) + '\n' +
      '· 근거: 고용보험법 제45조·제46조·별표 1, 시행령 제68조(대통령령 제37052호, 2026-12-31 공포 · 2027-01-01 시행), 고용노동부 고시 제2026-60호 · 2026-12-31 기준';
    lastCard = {
      title: '실업급여(구직급여)',
      subtitle: cond,
      headline: { label: heroLabelOf(r), value: heroValueOf(r), sub: heroSubOf(r) },
      rows: [
        { label: '소정급여일수', value: r.days + '일' },
        { label: '월(30일) 환산', value: wonText(r.monthly30) },
        { label: '예상 총 수급액', value: wonText(r.total) },
        { label: '2026년 이직 1일', value: wonText(r.daily2026) },
        { label: '2027년 이직 1일', value: wonText(r.daily2027) }
      ],
      notes: [
        r.year === 2027 ? '2027년 이직 기준 · 하한 68,480원 · 상한 70,568원(대통령령 제37052호 시행령 제68조제1항, 최저임금 × 8시간 × 1.374 × 60%)' : '2026년 이직 기준 · 하한 66,048원 · 상한 68,100원',
        '대기기간 7일 제외 · 2026-12-31 기준 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function applyPreset(key) {
    var list = Calc.UNEMPLOYMENT_BENEFIT.presets, p = null, i;
    for (i = 0; i < list.length; i++) {
      if (list[i].key === key) { p = list[i]; break; }
    }
    if (!p) return;
    if ($('ub-year')) $('ub-year').value = String(p.year);
    if ($('ub-age')) $('ub-age').value = p.senior ? 'senior' : 'under50';
    if ($('ub-band')) $('ub-band').value = p.band;
    if ($('ub-hours')) $('ub-hours').value = String(p.hours);
    if ($('ub-wage')) $('ub-wage').value = UI.won(p.monthlyWage);
    render();
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('ub-form');
    if (!form) return;

    ['ub-wage'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    PRESET_BUTTONS.forEach(function (pair) {
      var btn = $(pair[0]);
      if (btn) btn.addEventListener('click', function () { applyPreset(pair[1]); });
    });

    if (SHARE) {
      SHARE.init({
        page: 'unemployment-benefit.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-unemployment-benefit-' + SHARE.stamp() + '.png'; },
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
