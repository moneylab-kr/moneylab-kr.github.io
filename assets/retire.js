/* =========================================================
   퇴직금·퇴직소득세 & 실업급여 계산기 페이지 로직 (retire.html)
   ---------------------------------------------------------
   탭 2종
     ① 퇴직금·퇴직소득세 — 3개월 임금 직접 / 연봉 간편 입력,
        근속연수공제·환산급여공제·기본세율, IRP 과세이연 비교
     ② 실업급여(구직급여) — 이직 사유 판정, 이직 전 3개월 임금으로
        기초일액을 구해 1일 급여(상한 68,100·하한 66,048)와
        소정급여일수(120~270일), 월 환산·총액을 계산
   계산은 calc-core.js 에서만 합니다.
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var REASONS = (typeof Calc !== 'undefined' && Calc.UNEMPLOYMENT_REASONS) ? Calc.UNEMPLOYMENT_REASONS : {};
  var lastSev = null;
  var lastUnemp = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function readTab() { return checked('tab-unemp') ? 'unemp' : 'retire'; }
  function readWageMode() { return checked('wmode-salary') ? 'salary' : 'total'; }

  function readSevInput() {
    return {
      startDate: $('retire-start') ? $('retire-start').value : '',
      endDate: $('retire-end') ? $('retire-end').value : '',
      wageMode: readWageMode(),
      wage3m: val('retire-wage'),
      annualSalary: val('retire-salary')
    };
  }

  function readUnempInput() {
    return {
      leaveReason: selected('ru-reason') || 'involuntary',
      wage3m: val('ru-wage'),
      endDate: $('ru-end') ? $('ru-end').value : '',
      dailyHours: selected('ru-hours') || '8',
      age: val('ru-age'),
      insuredYears: val('ru-insured'),
      disabled: checked('ru-disabled')
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      tab: readTab(),
      start: $('retire-start') ? $('retire-start').value : '',
      end: $('retire-end') ? $('retire-end').value : '',
      wmode: readWageMode(),
      wage: val('retire-wage'),
      salary: val('retire-salary'),
      reason: selected('ru-reason') || 'involuntary',
      uend: $('ru-end') ? $('ru-end').value : '',
      uwage: val('ru-wage'),
      hours: selected('ru-hours') || '8',
      age: val('ru-age'),
      insured: val('ru-insured'),
      disabled: checked('ru-disabled') ? 1 : 0
    };
  }

  function selectRadio(ids, targetId) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = ids[i] === targetId;
    }
  }

  function applyParams(q) {
    var applied = false;
    if (q.tab === 'retire' || q.tab === 'unemp') {
      selectRadio(['tab-retire', 'tab-unemp'], q.tab === 'unemp' ? 'tab-unemp' : 'tab-retire');
      applied = true;
    }
    if (q.wmode === 'total' || q.wmode === 'salary') {
      selectRadio(['wmode-total', 'wmode-salary'], q.wmode === 'salary' ? 'wmode-salary' : 'wmode-total');
      applied = true;
    }
    var dates = { start: 'retire-start', end: 'retire-end', uend: 'ru-end' };
    for (var dk in dates) {
      if (!Object.prototype.hasOwnProperty.call(dates, dk)) continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(q[dk] || '')) && $(dates[dk])) {
        $(dates[dk]).value = String(q[dk]);
        applied = true;
      }
    }
    var money = { wage: 'retire-wage', salary: 'retire-salary', uwage: 'ru-wage', age: 'ru-age', insured: 'ru-insured' };
    for (var key in money) {
      if (!Object.prototype.hasOwnProperty.call(money, key)) continue;
      if (q[key] == null || q[key] === '') continue;
      var n = UI.parse(q[key]);
      if (n < 0) continue;
      if (n === 0 && key !== 'insured') continue;
      var el = $(money[key]);
      if (!el) continue;
      el.value = UI.won(n);
      applied = true;
    }
    if (q.reason && REASONS[q.reason] && $('ru-reason')) {
      $('ru-reason').value = q.reason;
      applied = true;
    }
    if (q.hours != null && q.hours !== '' && $('ru-hours')) {
      var h = Math.max(1, Math.min(8, Math.round(UI.parse(q.hours))));
      $('ru-hours').value = String(h);
      applied = true;
    }
    if (q.disabled != null && $('ru-disabled')) {
      $('ru-disabled').checked = String(q.disabled) === '1' || String(q.disabled) === 'true';
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    /* 퇴직금 실수령액은 퇴직금 탭에서만 다음 계산기로 넘깁니다. */
    if (readTab() === 'retire' && lastSev && lastSev.valid && lastSev.eligible && lastSev.net > 0) out.net = lastSev.net;
    if (lastUnemp && lastUnemp.valid && lastUnemp.monthly30 > 0) out.monthly = lastUnemp.monthly30;
    return out;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }

  function buildShare() {
    if (readTab() === 'unemp') buildShareUnemp();
    else buildShareSev();
    if (SHARE) SHARE.syncReco();
  }

  function buildShareSev() {
    var r = lastSev;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = ($('retire-start') ? $('retire-start').value : '') + ' ~ ' + ($('retire-end') ? $('retire-end').value : '') +
      ' · ' + (r.wageMode === 'salary' ? '연봉 ' + wonText(r.annualSalary) + ' 간편 입력' : '3개월 임금 ' + wonText(r.wage3m) + '원');
    lastSummary =
      '[머니랩 퇴직금·퇴직소득세 계산기]\n' +
      '조건: ' + cond + '\n' +
      '· 실수령액(세후): ' + wonText(r.net) + '\n' +
      '· 퇴직금(세전): ' + wonText(r.severance) + '\n' +
      '· 퇴직소득세: ' + wonText(r.incomeTax) + '\n' +
      '· 지방소득세: ' + wonText(r.localTax) + '\n' +
      '· 재직일수: ' + r.workDays + '일 · 근속 ' + r.years + '년\n' +
      '· IRP 과세이연 시 연금 수령(1~10년차) 예상 세금: ' + wonText(r.irpTaxLater) + ' (일시금 대비 ' + wonText(r.irpSaving) + ' 절감)';
    lastCard = {
      title: '퇴직금·퇴직소득세',
      subtitle: cond + ' · 2026년 기준',
      headline: {
        label: '실수령액 (세후)',
        value: wonText(r.net),
        sub: r.eligible
          ? '퇴직금 ' + wonText(r.severance) + ' − 세금 ' + wonText(r.totalTax)
          : '계속근로 1년 미만으로 법정 퇴직금 0원'
      },
      rows: [
        { label: '퇴직금 (세전)', value: wonText(r.severance) },
        { label: '퇴직소득세', value: wonText(r.incomeTax) },
        { label: '지방소득세', value: wonText(r.localTax) },
        { label: '1일 평균임금', value: wonText(r.avgDaily) },
        { label: '근속연수', value: r.years + '년' }
      ],
      notes: [
        '퇴직금 = 1일 평균임금 × 30일 × (재직일수 ÷ 365)로 계산했습니다.',
        'IRP로 이체하면 당장 세금 0원, 연금으로 받을 때 이연퇴직소득세의 70%(1~10년차)가 부과됩니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function buildShareUnemp() {
    var u = lastUnemp;
    if (!u || !u.valid) { lastSummary = ''; lastCard = null; return; }
    var condU = '3개월 임금 ' + wonText(u.wage3m) + ' · ' + u.hours + '시간 · 만 ' + u.age + '세 · 가입 ' + u.insuredYears + '년' +
      (u.eligibleByReason ? ' · 비자발적 이직' : ' · ' + u.reasonLabel);
    lastSummary =
      '[머니랩 실업급여(구직급여) 계산기]\n' +
      '조건: ' + condU + '\n' +
      '· 이직 사유: ' + u.reasonLabel + ' (' + (u.eligibleByReason ? '원칙 수급 가능' : '원칙 수급 불가') + ')\n' +
      '· 총 예상 수급액: ' + wonText(u.total) + '\n' +
      '· 1일 구직급여액: ' + wonText(u.daily) + '\n' +
      '· 소정급여일수: ' + u.days + '일 (7일 대기기간 제외)\n' +
      '· 30일 환산: ' + wonText(u.monthly30) + '\n' +
      '· 1일 평균임금: ' + wonText(u.avgDaily);
    lastCard = {
      title: '실업급여(구직급여)',
      subtitle: condU + ' · 2026년 이직 기준',
      headline: {
        label: '총 예상 수급액',
        value: wonText(u.total),
        sub: '1일 ' + wonText(u.daily) + ' × ' + u.days + '일'
      },
      rows: [
        { label: '1일 구직급여액', value: wonText(u.daily) },
        { label: '소정급여일수', value: u.days + '일' },
        { label: '30일 환산 수급액', value: wonText(u.monthly30) },
        { label: '1일 평균임금', value: wonText(u.avgDaily) },
        { label: '이직 사유', value: u.eligibleByReason ? '비자발적 (원칙 수급 가능)' : '수급 제한 확인' }
      ],
      notes: [
        '상한액 68,100원(기초일액 113,500원×60%), 하한액 66,048원(최저임금 10,320원×8시간×80%) 기준입니다.',
        '수급 자격에는 피보험단위기간 180일 이상 등 별도 요건이 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 표시 도우미 ---------- */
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

  /* ---------- ① 퇴직금·퇴직소득세 ---------- */
  function renderSev() {
    var mode = readWageMode();
    UI.show('retire-total-wrap', mode === 'total');
    UI.show('retire-salary-wrap', mode === 'salary');

    var r = Calc.retireSeveranceCalc(readSevInput());
    lastSev = r;

    UI.text('out-retire-net', wonText(r.net));
    UI.text('out-retire-gross', wonText(r.severance));
    UI.text('out-retire-tax', wonText(r.incomeTax));
    UI.text('out-retire-local', wonText(r.localTax));
    UI.text('out-retire-avg', wonText(r.avgDaily));
    UI.text('out-retire-days', r.valid ? UI.won(r.workDays) + '일' : '—');
    UI.text('out-retire-eff', r.severance > 0 ? UI.pct(r.effectiveRatePct, 2) : '—');
    UI.text('out-irp-now', wonText(r.totalTax));
    UI.text('out-irp-later', wonText(r.irpTaxLater));
    UI.text('out-irp-saving', wonText(r.irpSaving));

    if (!r.valid) {
      UI.text('out-retire-badge', '—');
      UI.text('out-retire-net-sub', '입사일과 퇴직일을 확인하세요');
      UI.text('retire-note', '입사일과 퇴직일을 올바르게 입력하면 퇴직금과 퇴직소득세를 계산합니다.');
      UI.text('irp-note', '퇴직금이 계산되면 IRP로 이체했을 때의 과세이연 효과를 함께 보여줍니다.');
      listWarnings('retire-warning', r.warnings);
      UI.html('retire-breakdown-body', '');
      return;
    }
    if (!r.eligible) {
      UI.text('out-retire-badge', r.workDays < 365 ? '1년 미만 · 법정 퇴직금 0원' : '퇴직금 없음');
      UI.text('out-retire-net-sub', '법정 퇴직금 대상이 아닙니다');
      UI.text('retire-note',
        r.workDays + '일 재직은 계속근로 1년(365일) 미만으로 법정 퇴직금이 0원입니다. ' +
        '취업규칙이나 근로계약에서 1년 미만 근로자에게도 퇴직금을 지급하기로 정했다면 회사 기준을 따르세요.');
    } else {
      UI.text('out-retire-badge', '실효세율 ' + UI.pct(r.effectiveRatePct, 2) + ' · 근속 ' + r.years + '년');
      UI.text('out-retire-net-sub',
        '퇴직금 ' + wonText(r.severance) + '에서 퇴직소득세·지방소득세 ' + wonText(r.totalTax) + '을 뺀 금액');
      UI.text('retire-note',
        (r.wageMode === 'salary'
          ? '연봉 ' + wonText(r.annualSalary) + '을 12개월로 나눠 3개월분(' + wonText(r.wage3m) + ')을 임금 총액으로 환산했습니다. '
          : '퇴직 전 3개월 임금 총액 ' + wonText(r.wage3m) + '원으로 계산했습니다. ') +
        '퇴직 전 3개월(' + r.periodStart + ' ~ ' + r.periodEnd + ', ' + r.days3m + '일) 1일 평균임금 ' + wonText(r.avgDaily) +
        ' · 재직 ' + UI.won(r.workDays) + '일(근속 ' + r.years + '년, 1년 미만 기간은 1년으로 올림)입니다. ' +
        '평균임금이 통상임금보다 낮으면 통상임금을 기준으로 해야 하며, 상여·연차수당의 산입 범위는 회사 규정과 법령에 따라 달라집니다.');
    }
    UI.text('irp-note', r.eligible
      ? '퇴직금 전액을 퇴직일부터 60일 이내 IRP·연금저축 등 연금계좌로 옮기면 퇴직소득세·지방소득세 ' + wonText(r.totalTax) +
        '을 지금 내지 않고 과세이연합니다. 연금으로 받을 때 이연퇴직소득세의 70%(연금수령 1~10년차, 11~20년차 60%, 20년 초과 50%)가 부과되어, 1~10년차 기준 ' +
        wonText(r.irpTaxLater) + '으로 일시금보다 ' + wonText(r.irpSaving) + ' 가볍습니다. 운용수익에는 연금소득세(3.3~5.5%)가 붙습니다.'
      : '법정 퇴직금이 발생하지 않으면 IRP로 옮길 퇴직금도 없습니다.');

    listWarnings('retire-warning', r.warnings);

    var rows = [];
    if (r.wageMode === 'salary') {
      rows.push(row('연봉 (간편 입력)', wonText(r.annualSalary) + ' (3개월 임금 ' + wonText(r.wage3m) + '원 = 연봉 ÷ 4)'));
    } else {
      rows.push(row('퇴직 전 3개월 임금 총액', wonText(r.wage3m) + '원'));
    }
    rows.push(row('재직일수', UI.won(r.workDays) + '일 (' + ($('retire-start') ? $('retire-start').value : '') + ' ~ ' + ($('retire-end') ? $('retire-end').value : '') + ')'));
    rows.push(row('퇴직 전 3개월 일수', r.days3m + '일 (' + r.periodStart + ' ~ ' + r.periodEnd + ')'));
    rows.push(row('1일 평균임금', wonText(r.avgDaily) + ' (' + wonText(r.wage3m) + ' ÷ ' + r.days3m + '일)'));
    rows.push(row('퇴직금 (세전)', wonText(r.severance) + ' (평균임금 × 30 × ' + UI.won(r.workDays) + ' ÷ 365)', { bold: true }));
    rows.push(row('근속연수', r.years + '년'));
    rows.push(row('근속연수공제', wonText(r.serviceDeduction)));
    rows.push(row('환산급여', wonText(r.convertedSalary) + ' ((퇴직금 − 근속연수공제) × 12 ÷ ' + r.years + ')'));
    rows.push(row('환산급여공제', wonText(r.convertedDeduction)));
    rows.push(row('과세표준', wonText(r.taxBase)));
    rows.push(row('환산산출세액', wonText(r.convertedTax) + ' (기본세율 ' + UI.pct(r.ratePct, 0) + ')'));
    rows.push(row('퇴직소득세', wonText(r.incomeTax) + ' (환산산출세액 × ' + r.years + ' ÷ 12)'));
    rows.push(row('지방소득세', wonText(r.localTax) + ' (퇴직소득세 × 10%)'));
    rows.push(row('실수령액', wonText(r.net), { accent: true }));
    UI.html('retire-breakdown-body', rows.join(''));
  }

  /* ---------- ② 실업급여 ---------- */
  function renderUnemp() {
    var r = Calc.retireUnemploymentCalc(readUnempInput());
    lastUnemp = r;

    UI.text('out-ru-total', wonText(r.total));
    UI.text('out-ru-daily', wonText(r.daily));
    UI.text('out-ru-days', r.days + '일');
    UI.text('out-ru-monthly', wonText(r.monthly30));
    UI.text('out-ru-avg', wonText(r.avgDaily));

    var appliedText = r.applied === 'upper' ? '상한액 적용 (기초일액 113,500원 한도)'
      : r.applied === 'lower' ? '하한액 적용 (최저임금의 80%)'
      : r.applied === 'base' ? '평균임금의 60% 그대로 적용' : '—';
    UI.text('out-ru-daily-sub', appliedText);

    renderDaysTable(r);

    if (!r.valid) {
      UI.text('out-ru-badge', '—');
      UI.text('out-ru-total-sub', '이직 전 3개월 임금 총액을 입력하세요');
      UI.text('ru-note', '이직 전 3개월 임금 총액을 입력하면 2026년 기준 예상 수급액과 수급기간을 계산합니다.');
      listWarnings('ru-warning', r.warnings);
      UI.html('ru-breakdown-body', '');
      return;
    }

    var seniorText = r.disabled ? '장애인' : (r.age >= 50 ? '만 ' + r.age + '세 · 50세 이상' : '만 ' + r.age + '세 · 50세 미만');
    UI.text('out-ru-badge', r.eligibleByReason ? '수급 가능 · ' + seniorText : '이직 사유 확인 필요');
    UI.text('out-ru-total-sub',
      r.eligibleByReason
        ? '1일 ' + wonText(r.daily) + ' × ' + r.days + '일 (7일 대기기간 제외)'
        : '이직 사유상 원칙적으로 수급 불가 — 아래 판정을 확인하세요');

    var note = '이직 전 3개월(' + (r.periodStart ? r.periodStart + ' ~ ' + r.periodEnd : '90일 가정') + ', ' + r.days3m + '일) 임금 총액 ' +
      wonText(r.wage3m) + '원 ÷ ' + r.days3m + '일 = 1일 평균임금 ' + wonText(r.avgDaily) + '원, 그 60%는 ' + wonText(r.benefit) + '원입니다. ';
    if (r.applied === 'lower') note += '하한액 ' + wonText(r.lowerDaily) + '원보다 낮아 하한액을 적용했습니다. ';
    else if (r.applied === 'upper') note += '기초일액 상한 113,500원을 넘어 상한액 ' + wonText(r.upperDaily) + '원을 적용했습니다. ';
    else note += '하한액 ' + wonText(r.lowerDaily) + '원과 상한액 ' + wonText(r.upperDaily) + '원 사이여서 그대로 적용했습니다. ';
    note += r.hours + '시간 근무 기준, ' + seniorText + '·고용보험 가입 ' + r.insuredYears + '년 → 소정급여일수 ' + r.days + '일(약 ' +
      UI.pct(r.monthsApprox, 1) + '개월)입니다. 수급 가능 기간은 이직일 다음 날부터 12개월이며, 2026년 1월 1일 이후 이직자 기준입니다.';
    UI.text('ru-note', note);

    listWarnings('ru-warning', r.warnings);

    var appliedLabel = r.applied === 'upper' ? '상한액 적용 (기초일액 상한 113,500원)'
      : r.applied === 'lower' ? '하한액 적용' : '평균임금의 60% 적용';
    var rows = [
      row('이직 사유', r.reasonLabel + ' — ' + (r.eligibleByReason ? '원칙 수급 가능' : '원칙 수급 불가 (예외·심사 확인)')),
      row('이직 전 3개월 일수', r.days3m + '일' + (r.periodStart ? ' (' + r.periodStart + ' ~ ' + r.periodEnd + ')' : ' (90일 가정)')),
      row('이직 전 3개월 임금 총액', wonText(r.wage3m)),
      row('1일 평균임금 (총액 ÷ ' + r.days3m + '일)', wonText(r.avgDaily)),
      row('기초일액 (상한 113,500원 적용)', wonText(r.baseDaily)),
      row('평균임금의 60%', wonText(r.benefit)),
      row('하한액 (10,320원 × ' + r.hours + '시간 × 80%)', wonText(r.lowerDaily)),
      row('상한액 (2026년, 113,500원 × 60%)', wonText(r.upperDaily)),
      row('적용 1일 구직급여액', wonText(r.daily) + ' (' + appliedLabel + ')', { bold: true }),
      row('소정급여일수', r.days + '일 (' + r.band.band + ' · ' + seniorText + ')'),
      row('예상 수급 기간', '약 ' + UI.pct(r.monthsApprox, 1) + '개월 (30일 기준 월 환산 ' + wonText(r.monthly30) + ')'),
      row('총 예상 수급액', wonText(r.total), { accent: true })
    ];
    UI.html('ru-breakdown-body', rows.join(''));
  }

  /* 소정급여일수 표 (고용보험법 별표 1) */
  function renderDaysTable(r) {
    var bands = (typeof Calc !== 'undefined' && Calc.UNEMPLOYMENT_BANDS) ? Calc.UNEMPLOYMENT_BANDS : [];
    if (!bands.length) return;
    var currentKey = r.band ? r.band.key : '';
    var html = bands.map(function (b) {
      var on = b.key === currentKey;
      var cls = on ? ' class="is-highlight"' : '';
      var under = b.under50 + (on && !r.senior ? ' ← 내 조건' : '');
      var senior = b.senior + (on && r.senior ? ' ← 내 조건' : '');
      return '<tr' + cls + '><td>' + UI.escape(b.band) + '</td><td>' + under + '</td><td>' + senior + '</td></tr>';
    });
    UI.html('ru-days-body', html.join(''));
  }

  /* ---------- 탭 전환 ---------- */
  function syncTabs() {
    var unemp = readTab() === 'unemp';
    UI.show('retire-grid', !unemp);
    UI.show('unemp-grid', unemp);
    UI.show('result-retire', !unemp);
    UI.show('result-unemp', unemp);
    UI.show('retire-table-card', !unemp);
    UI.show('irp-card', !unemp);
    UI.show('unemp-table-card', unemp);
    UI.show('ru-days-card', unemp);
  }

  function render() {
    syncTabs();
    renderSev();
    renderUnemp();
    buildShare();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('retire-form') && !$('unemp-form')) return;

    ['retire-wage', 'retire-salary', 'ru-wage', 'ru-age', 'ru-insured'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    ['retire-form', 'unemp-form'].forEach(function (id) {
      var form = $(id);
      if (!form) return;
      form.addEventListener('input', render);
      form.addEventListener('change', render);
      UI.bindChips(form, render);
    });

    ['tab-retire', 'tab-unemp', 'wmode-total', 'wmode-salary',
      'ru-reason', 'ru-hours', 'ru-disabled'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'retire.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-retire-' + SHARE.stamp() + '.png'; },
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
