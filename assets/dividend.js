/* =========================================================
   배당 계산기 페이지 로직
   ---------------------------------------------------------
   탭 4종
     ① 배당금 계산(복리)  ② 목표 배당금 역산(월/연 · 과세 방식)
     ③ 배당률·수익률      ④ 배당락일·마지막 매수일
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var ACCOUNT_IDS = {
    general: 'acc-general',
    generalUS: 'acc-general-us',
    isa200: 'acc-isa200',
    isa400: 'acc-isa400'
  };
  var ACCOUNT_ORDER = ['general', 'generalUS', 'isa200', 'isa400'];

  var MODE_IDS = {
    forward: 'mode-forward',
    reverse: 'mode-reverse',
    yield: 'mode-yield',
    exdate: 'mode-exdate'
  };

  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }
  function selVal(id, fallback) {
    var el = $(id);
    var v = el ? String(el.value || '') : '';
    return v ? v : fallback;
  }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var lastSummary = '';
  var lastCard = null;
  var lastForwardMine = null;

  /* ---------- 공유 링크에 담을 현재 조건 ---------- */
  function contextParams() {
    return {
      mode: readMode(),
      account: readAccount(),
      amount: val('principal'),
      monthly: val('monthly'),
      rate: val('yield-rate'),
      growth: val('growth-rate'),
      years: val('years'),
      target: val('rev-target'),
      revRate: val('rev-yield-rate'),
      revTax: selVal('rev-tax', 'general'),
      period: readPeriod(),
      price: val('stock-price'),
      shares: val('stock-shares'),
      dps: val('dps'),
      pay: selVal('pay-count', '4'),
      market: selVal('yield-market', 'domestic'),
      now: ($('stock-current-price') && String($('stock-current-price').value || '').trim() === '') ? '' : val('stock-current-price'),
      record: $('record-date') ? String($('record-date').value || '') : '',
      exdateMarket: selVal('exdate-market', 'kr')
    };
  }

  /* ---------- 공유 링크로 들어온 조건 복원 ---------- */
  function applyParams(q) {
    var applied = false;

    if (q.mode && MODE_IDS[q.mode]) {
      var modeRadio = $(MODE_IDS[q.mode]);
      if (modeRadio) modeRadio.checked = true;
      applied = true;
    }
    if (q.account && ACCOUNT_IDS[q.account]) {
      var accRadio = $(ACCOUNT_IDS[q.account]);
      if (accRadio) accRadio.checked = true;
      applied = true;
    }

    var money = {
      amount: 'principal',
      monthly: 'monthly',
      years: 'years',
      target: 'rev-target',
      price: 'stock-price',
      shares: 'stock-shares',
      dps: 'dps',
      now: 'stock-current-price'
    };
    for (var key in money) {
      if (!Object.prototype.hasOwnProperty.call(money, key)) continue;
      if (q[key] == null || q[key] === '') continue;
      var el = $(money[key]);
      if (!el) continue;
      var n = UI.parse(q[key]);
      if (n < 0) continue;
      el.value = UI.won(n);
      applied = true;
    }

    var decimals = { rate: 'yield-rate', growth: 'growth-rate', revRate: 'rev-yield-rate' };
    for (var d in decimals) {
      if (!Object.prototype.hasOwnProperty.call(decimals, d)) continue;
      if (q[d] == null || q[d] === '') continue;
      var elD = $(decimals[d]);
      if (!elD) continue;
      elD.value = String(UI.parse(q[d]));
      applied = true;
    }

    var selects = { revTax: 'rev-tax', pay: 'pay-count', market: 'yield-market', exdateMarket: 'exdate-market' };
    for (var sk in selects) {
      if (!Object.prototype.hasOwnProperty.call(selects, sk)) continue;
      if (q[sk] == null || q[sk] === '') continue;
      var elS = $(selects[sk]);
      if (!elS) continue;
      elS.value = String(q[sk]);
      applied = true;
    }

    if (q.period === 'year' || q.period === 'month') {
      var periodRadio = $(q.period === 'year' ? 'rev-period-year' : 'rev-period-month');
      if (periodRadio) periodRadio.checked = true;
      applied = true;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(q.record || '')) && $('record-date')) {
      $('record-date').value = String(q.record);
      applied = true;
    }
    return applied;
  }

  /* ---------- 교차 추천에 넘길 값 ---------- */
  function recoValues() {
    var out = {};
    if (readMode() === 'reverse' && lastRevPlan) {
      out.amount = lastRevPlan.principalRounded;
      out.target = lastRevPlan.targetMonthlyNet;
    } else if (lastForwardMine) {
      out.amount = lastForwardMine.invested;
      out.target = lastForwardMine.monthlyNetLast;
    }
    if (!out.amount) {
      var p = val('principal');
      if (p > 0) out.amount = p;
    }
    if (!out.target) {
      var t = val('rev-target');
      if (t > 0) out.target = t;
    }
    return out;
  }

  function readAccount() {
    if (checked(ACCOUNT_IDS.isa400)) return 'isa400';
    if (checked(ACCOUNT_IDS.isa200)) return 'isa200';
    if (checked(ACCOUNT_IDS.generalUS)) return 'generalUS';
    return 'general';
  }

  function readMode() {
    if (checked(MODE_IDS.reverse)) return 'reverse';
    if (checked(MODE_IDS.yield)) return 'yield';
    if (checked(MODE_IDS.exdate)) return 'exdate';
    return 'forward';
  }

  /** 목표 배당금 역산 — 월/연 목표, 과세 방식 */
  function readPeriod() {
    var el = $('rev-period-year');
    return el && el.checked ? 'year' : 'month';
  }

  function readRevTax() {
    var el = $('rev-tax');
    var v = el ? String(el.value || '') : '';
    return Calc.DIVIDEND_TAX_TYPES[v] ? v : 'general';
  }

  /** 목표 기간에 맞춰 라벨·단위·빠른 선택 금액을 바꿉니다 */
  var lastTarget = { month: null, year: null };
  var activePeriod = 'month';

  function syncRevPeriod(period) {
    var label = $('rev-target-label');
    if (label) label.textContent = period === 'year' ? '목표 연 세후 배당금' : '목표 월 세후 배당금';
    var unit = $('rev-target-unit');
    if (unit) unit.textContent = period === 'year' ? '원 / 년' : '원 / 월';

    var panel = $('panel-reverse');
    if (!panel || !panel.querySelectorAll) return;
    var btns = panel.querySelectorAll('.chips button');
    if (!btns || !btns.length) return;
    var vals = period === 'year'
      ? ['3600000', '6000000', '12000000', '24000000']
      : ['300000', '500000', '1000000', '2000000'];
    var texts = period === 'year'
      ? ['연 360만', '연 600만', '연 1,200만', '연 2,400만']
      : ['30만', '50만', '100만', '200만'];
    for (var i = 0; i < btns.length && i < vals.length; i++) {
      btns[i].setAttribute('data-value', vals[i]);
      btns[i].textContent = texts[i];
    }
  }

  function todayISO() {
    var d = new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function koDate(iso, weekday) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return '—';
    return m[1] + '년 ' + parseInt(m[2], 10) + '월 ' + parseInt(m[3], 10) + '일' +
      (weekday ? ' (' + weekday + ')' : '');
  }

  function signedWon(n) {
    var v = Math.round(n);
    return (v > 0 ? '+' : (v < 0 ? '-' : '')) + UI.won(Math.abs(v)) + '원';
  }

  /* ---------- 경고 문구 ---------- */
  function buildWarnings(account, input) {
    var out = [];
    if (!account || account === 'general' || account === 'generalUS') return out;
    var yearly = input.monthly * 12;
    var firstYear = input.principal + yearly;
    var total = input.principal + yearly * input.years;
    if (firstYear > 20000000) {
      out.push('ISA 연간 납입한도는 2,000만 원입니다. 첫해 납입액이 ' + UI.won(firstYear) + '원이라 실제로는 한도까지만 넣을 수 있습니다.');
    }
    if (total > 100000000) {
      out.push('ISA 총 납입한도는 1억 원입니다. 투자 기간 전체 납입액 ' + UI.shortWon(total) + '은 한도를 넘으므로, 초과분은 일반계좌로 운용해야 합니다.');
    }
    if (input.years > 0 && input.years < 3) {
      out.push('ISA는 의무가입기간 3년을 채워야 비과세·분리과세 혜택이 적용됩니다. 3년 미만 해지 시 일반 과세될 수 있습니다.');
    }
    return out;
  }

  function renderWarnings(list) {
    var box = $('div-warning');
    if (!box) return;
    if (!list.length) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = list.map(function (t) { return '<p style="margin:0 0 4px">· ' + UI.escape(t) + '</p>'; }).join('');
  }

  /* ---------- 기준선 카드 ---------- */
  function paintBar(id, ratioPct, level) {
    var el = $(id);
    if (!el) return;
    var p = Math.max(0, Math.min(100, isFinite(ratioPct) ? ratioPct : 0));
    el.style.width = p.toFixed(1) + '%';
    if (el.classList) {
      el.classList.remove('is-warn');
      el.classList.remove('is-over');
      if (level === 'over') el.classList.add('is-over');
      else if (level === 'warn') el.classList.add('is-warn');
    }
    if (el.setAttribute) el.setAttribute('aria-valuenow', String(Math.round(p)));
  }

  function paintBadge(id, text, variant) {
    var el = $(id);
    if (!el) return;
    el.textContent = text;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      el.classList.remove('badge--isa');
      el.classList.add('badge--' + variant);
    }
  }

  function barLevel(line, isa) {
    if (isa) return 'safe';   // ISA는 기준선 합산 대상이 아니므로 경고색을 쓰지 않습니다.
    if (line.exceeded) return 'over';
    return line.ratioPct >= 70 ? 'warn' : 'safe';
  }

  function badgeOf(line, isa) {
    if (isa) return { text: '합산 제외', variant: 'isa' };
    if (line.exceeded) {
      return line.excess > 0
        ? { text: '+' + UI.won(line.excess) + '원 초과', variant: 'over' }
        : { text: '기준선 도달', variant: 'over' };
    }
    return { text: '여유 ' + UI.shortWon(line.remaining), variant: line.ratioPct >= 70 ? 'warn' : 'safe' };
  }

  function thresholdLineNote(line, isa, kind, hasRows) {
    if (isa) {
      return kind === 'health'
        ? '건보료 합산 대상이 아닙니다. ISA 이익은 소득 산정에서 빠집니다.'
        : '종합과세 합산 대상이 아닙니다. ISA는 9.9% 분리과세로 끝납니다.';
    }
    var out;
    if (line.exceeded) {
      out = line.excess > 0
        ? '기준을 ' + UI.won(line.excess) + '원 넘었습니다.'
        : '기준선과 같은 금액입니다. 1원이라도 넘으면 대상이 됩니다.';
      out += kind === 'health'
        ? ' 소득월액보험료가 추가로 붙고, 피부양자 자격도 위태로워집니다.'
        : ' 다른 소득과 합산해 6~45% 누진세율로 신고해야 합니다.';
      return out;
    }
    out = UI.won(line.remaining) + '원 남았습니다.';
    if (line.crossedYear) {
      out += ' 지금 조건이면 ' + line.crossedYear + '년차에 넘습니다.';
    } else if (hasRows) {
      out += ' 입력한 기간 안에는 넘지 않습니다.';
    }
    return out;
  }

  function renderThresholdCard(check, years) {
    var isa = check.isa;
    UI.text('th-gross', '세전 연배당 ' + UI.won(check.grossYearly) + '원' + (years > 0 ? ' · ' + years + '년차 기준' : ''));

    var scope;
    if (isa) {
      scope = 'ISA 배당소득은 9.9% 분리과세(비과세 한도 포함)라 아래 두 기준선의 합산에서 빠집니다. 막대는 참고용 위치입니다.';
    } else if (check.account === 'generalUS') {
      scope = '미국 배당도 국내 신고 때 금융소득에 합산됩니다. 아래 기준선은 국내 소득과 합친 금액 기준입니다.';
    } else {
      scope = '일반계좌 배당소득은 근로·사업소득과 합산해 아래 기준선을 넘으면 건보료·종합과세 대상이 됩니다.';
    }
    UI.text('th-scope', scope);

    var health = check.health;
    var comp = check.comprehensive;

    var hb = badgeOf(health, isa);
    paintBadge('th-health-badge', hb.text, hb.variant);
    paintBar('th-health-fill', health.ratioPct, barLevel(health, isa));
    UI.text('th-health-note', thresholdLineNote(health, isa, 'health', years > 0));

    var cb = badgeOf(comp, isa);
    paintBadge('th-comp-badge', cb.text, cb.variant);
    paintBar('th-comp-fill', comp.ratioPct, barLevel(comp, isa));
    UI.text('th-comp-note', thresholdLineNote(comp, isa, 'comp', years > 0));

    var isaNote = $('th-isa-note');
    if (isaNote) {
      if (isa) {
        isaNote.hidden = false;
        isaNote.textContent = 'ISA 계좌 배당소득은 분리과세 대상이라 건보료·종합과세 합산(1,000만/2,000만 원)에 포함되지 않아요! ' +
          '다만 ISA 밖 일반계좌에서 받는 배당은 그대로 합산되니, 두 계좌를 함께 굴린다면 합산 소득으로 판단하세요.';
      } else {
        isaNote.hidden = true;
        isaNote.textContent = '';
      }
    }

    UI.text('th-foot', '지역가입자·피부양자는 금융소득 1,000만 원 초과부터 소득월액보험료가 부과되고, 직장가입자는 보수 외 소득 2,000만 원 초과부터 추가 부과됩니다. 2026년부터는 고배당기업 배당을 분리과세로 선택할 수 있어 종합과세 합산에서 빠질 수 있습니다.');
  }

  /* ---------- 정방향(배당금 계산) ---------- */
  function renderForward() {
    var input = {
      principal: val('principal'),
      monthly: val('monthly'),
      annualYieldPct: val('yield-rate'),
      growthPct: val('growth-rate'),
      years: val('years'),
      drip: checked('drip'),
      account: readAccount()
    };

    var cmp = Calc.compareAccounts(input);
    var mine = cmp[input.account];
    UI.text('out-account-label', Calc.ACCOUNTS[input.account].label);

    // 핵심 수치
    UI.text('out-net-monthly', UI.won(mine.monthlyNetLast) + '원');
    UI.text('out-net-monthly-sub', mine.years > 0
      ? mine.years + '년차 기준 · 세전 ' + UI.won(mine.monthlyGrossLast) + '원'
      : '기간을 1년 이상 입력하세요');

    UI.text('out-gross-monthly', UI.won(mine.monthlyGrossLast) + '원');
    UI.text('out-gross-yearly', UI.won(mine.yearlyGrossLast) + '원');
    UI.text('out-net-yearly', UI.won(mine.yearlyNetLast) + '원');
    UI.text('out-invested', UI.won(mine.invested) + '원');
    UI.text('out-invested-sub', UI.shortWon(mine.invested));
    UI.text('out-final', UI.won(mine.finalValue) + '원');
    UI.text('out-final-sub', UI.shortWon(mine.finalValue));

    UI.text('out-total-gross', UI.won(mine.dividendGross) + '원');
    UI.text('out-total-tax', UI.won(mine.taxTotal) + '원');
    UI.text('out-total-net', UI.won(mine.dividendNet) + '원');

    // 계좌 비교 표
    var rows = ACCOUNT_ORDER.map(function (key) {
      var r = cmp[key];
      var hl = key === input.account ? ' class="is-highlight"' : '';
      return '<tr' + hl + '><td>' + UI.escape(Calc.ACCOUNTS[key].label) + '</td>' +
        '<td>' + UI.won(r.taxTotal) + '</td>' +
        '<td>' + UI.won(r.dividendNet) + '</td>' +
        '<td>' + UI.won(r.finalValue) + '</td></tr>';
    }).join('');
    UI.html('compare-body', rows);

    // ISA 절세액
    var save = Calc.isaSaving(cmp, input.account);
    var isGeneral = input.account === 'general' || input.account === 'generalUS';
    if (isGeneral) {
      var best = cmp.isa400.taxTotal <= cmp.isa200.taxTotal ? 'isa400' : 'isa200';
      var bestSave = cmp[input.account].taxTotal - cmp[best].taxTotal;
      UI.text('out-isa-saving', UI.won(bestSave) + '원');
      UI.text('out-isa-saving-note',
        '지금 조건에서 ' + Calc.ACCOUNTS[input.account].label + ' 대신 ISA(' + Calc.ACCOUNTS[best].label + ')로 운용하면 세금을 ' +
        UI.won(bestSave) + '원 덜 냅니다. 위 표에서 계좌를 바꿔 확인해 보세요.');
    } else {
      UI.text('out-isa-saving', UI.won(save.taxSaving) + '원');
      UI.text('out-isa-saving-note',
        '일반계좌로 같은 투자를 했다면 세금 ' + UI.won(cmp.general.taxTotal) + '원, ' +
        Calc.ACCOUNTS[input.account].label + '은 ' + UI.won(mine.taxTotal) + '원입니다. ' +
        '세후 배당은 ' + UI.won(save.dividendExtra) + '원 더 많습니다.');
    }

    // 금융소득 기준선 카드
    renderThresholdCard(Calc.dividendThresholdCheck({
      grossYearly: mine.yearlyGrossLast,
      account: input.account,
      rows: mine.rows
    }), mine.years);

    // 차트 (선택 계좌)
    var chartRows = mine.rows.map(function (r) {
      return { year: r.year, invested: r.invested, dividendNetCum: r.dividendNetCum };
    });
    UI.stackedBarChart('div-chart', chartRows);

    // 연도별 표
    var body = mine.rows.map(function (r) {
      return '<tr><td>' + r.year + '년차</td>' +
        '<td>' + UI.won(r.invested) + '</td>' +
        '<td>' + UI.won(r.dividendGrossYear) + '</td>' +
        '<td>' + UI.won(r.taxYear) + '</td>' +
        '<td>' + UI.won(r.dividendNetYear) + '</td>' +
        '<td>' + UI.won(r.valueAfterTax) + '</td></tr>';
    }).join('');
    UI.html('yearly-body', body || '<tr><td colspan="6">투자 기간을 1년 이상 입력하세요.</td></tr>');

    // 요약 문장
    var summary;
    if (mine.years === 0) {
      summary = '투자 기간을 입력하면 결과가 계산됩니다.';
    } else {
      summary = input.years + '년 동안 원금 ' + UI.shortWon(mine.invested) +
        '을 넣으면, 마지막 해에는 세후 월배당 ' + UI.shortWon(mine.monthlyNetLast) +
        '을 받습니다. 원금과 세후 배당을 합치면 ' + UI.shortWon(mine.finalValue) + '이 됩니다.';
      if (!input.drip) {
        summary += ' 배당 재투자를 끄면 배당금은 재투자되지 않고 현금으로 빠집니다.';
      }
    }
    UI.text('div-summary', summary);

    renderWarnings(buildWarnings(input.account, input));

    /* 결과 요약 텍스트·이미지 카드 */
    lastForwardMine = mine;
    if (mine.years > 0) {
      var cond = '원금 ' + UI.won(input.principal) + '원 + 월 ' + UI.won(input.monthly) + '원 · 연 배당률 ' + UI.pct(input.annualYieldPct, 2) +
        ' · 성장 ' + UI.pct(input.growthPct, 2) + ' · ' + input.years + '년 · ' + Calc.ACCOUNTS[input.account].label +
        (input.drip ? ' · 배당 재투자' : '');
      lastSummary =
        '[세후지갑 배당금 계산기]\n' +
        '조건: ' + cond + '\n' +
        '· 세후 월배당(마지막 해): ' + UI.won(mine.monthlyNetLast) + '원\n' +
        '· 세후 연배당: ' + UI.won(mine.yearlyNetLast) + '원\n' +
        '· 세전 연배당: ' + UI.won(mine.yearlyGrossLast) + '원\n' +
        '· 총 투입 원금: ' + UI.won(mine.invested) + '원\n' +
        '· 세금 합계: ' + UI.won(mine.taxTotal) + '원\n' +
        '· 원금 + 세후 배당: ' + UI.won(mine.finalValue) + '원';
      lastCard = {
        title: '배당금 계산',
        subtitle: cond,
        headline: {
          label: '세후 월배당 (마지막 해)',
          value: UI.won(mine.monthlyNetLast) + '원',
          sub: '세후 연배당 ' + UI.won(mine.yearlyNetLast) + '원 · 세전 월배당 ' + UI.won(mine.monthlyGrossLast) + '원'
        },
        rows: [
          { label: '총 투입 원금', value: UI.won(mine.invested) + '원' },
          { label: '총 배당금 (세전)', value: UI.won(mine.dividendGross) + '원' },
          { label: '세금 합계', value: UI.won(mine.taxTotal) + '원' },
          { label: '세후 배당 합계', value: UI.won(mine.dividendNet) + '원' },
          { label: '원금 + 세후 배당', value: UI.won(mine.finalValue) + '원' }
        ],
        notes: [
          '배당률과 배당 성장률이 그대로 유지되고 ' + (input.drip ? '배당을 재투자한다' : '배당을 재투자하지 않는다') + '는 가정입니다.',
          'ISA·미국 직투는 과세 구조가 달라 실제 수령액이 다를 수 있습니다.'
        ],
        dateLabel: (SHARE ? SHARE.koToday() : '')
      };
    } else {
      lastSummary = '';
      lastCard = null;
    }
  }

  /* ---------- 역산(목표 배당금) ---------- */
  var lastRevPlan = null;

  function renderReverse() {
    var period = readPeriod();
    var targetEl = $('rev-target');

    // 월 ↔ 연 목표를 바꾸면 금액을 환산합니다 (이전에 입력한 값이 있으면 그대로 복원)
    if (targetEl && period !== activePeriod) {
      var current = UI.parse(targetEl.value);
      lastTarget[activePeriod] = current;
      var next = lastTarget[period] != null
        ? lastTarget[period]
        : (period === 'year' ? Math.round(current * 12) : Math.round(current / 12));
      lastTarget[period] = next;
      targetEl.value = UI.won(next);
      activePeriod = period;
    }

    syncRevPeriod(period);

    var target = val('rev-target');
    var yPct = val('rev-yield-rate');
    var taxType = readRevTax();
    var revBox = $('rev-threshold');
    lastTarget[activePeriod] = target;

    if (target <= 0 || yPct <= 0) {
      lastRevPlan = null;
      UI.text('out-required', '—');
      UI.text('out-required-sub', '목표 배당금과 예상 배당률을 입력하세요.');
      UI.text('out-rev-net-monthly', '—');
      UI.text('out-rev-net-yearly', '—');
      UI.text('out-rev-gross-monthly', '—');
      UI.text('out-rev-gross-yearly', '—');
      UI.text('out-rev-tax', '—');
      UI.text('out-rev-tax-sub', '');
      UI.text('out-rev-rate', '—');
      UI.html('rev-body', '');
      UI.text('rev-note', '목표 배당금과 예상 배당률을 0보다 크게 입력하면 필요한 투자 원금을 계산합니다.');
      if (revBox) { revBox.hidden = true; revBox.textContent = ''; }
      UI.text('rev-th-gross', '세전 연배당 —');
      paintBadge('rev-th-health-badge', '—', 'safe');
      paintBar('rev-th-health-fill', 0, 'safe');
      UI.text('rev-th-health-note', '');
      paintBadge('rev-th-comp-badge', '—', 'safe');
      paintBar('rev-th-comp-fill', 0, 'safe');
      UI.text('rev-th-comp-note', '');
      UI.text('rev-th-foot', '');
      lastSummary = '';
      lastCard = null;
      return;
    }

    var plan = Calc.targetDividendPlan({
      targetNet: target,
      period: period,
      annualYieldPct: yPct,
      taxType: taxType
    });
    lastRevPlan = plan;

    // 과세 방식별(계좌별) 필요한 원금 비교
    var monthlyNet = plan.targetMonthlyNet;
    var rows = ACCOUNT_ORDER.map(function (key) {
      var r = Calc.requiredPrincipal({ targetMonthlyNet: monthlyNet, annualYieldPct: yPct, account: key });
      var hl = key === plan.account ? ' class="is-highlight"' : '';
      return '<tr' + hl + '><td>' + UI.escape(Calc.ACCOUNTS[key].label) + '</td>' +
        '<td>' + UI.won(r.principalRounded) + '</td>' +
        '<td>' + UI.won(r.grossMonthly) + '</td>' +
        '<td>' + UI.won(r.taxYearly) + '</td></tr>';
    }).join('');
    UI.html('rev-body', rows);

    UI.text('out-rev-head', plan.taxTypeLabel);
    UI.text('out-required', UI.won(plan.principalRounded) + '원');
    UI.text('out-required-sub',
      '연 배당률 ' + UI.pct(yPct, 2) + ' · ' + plan.taxTypeLabel +
      ' 기준 · 세전 월배당 ' + UI.won(plan.grossMonthly) + '원 필요');

    UI.text('out-rev-net-monthly', UI.won(plan.targetMonthlyNet) + '원');
    UI.text('out-rev-net-yearly', UI.won(plan.targetYearlyNet) + '원');
    UI.text('out-rev-gross-monthly', UI.won(plan.grossMonthly) + '원');
    UI.text('out-rev-gross-yearly', UI.won(plan.grossYearly) + '원');
    UI.text('out-rev-tax', UI.won(plan.taxYearly) + '원');
    UI.text('out-rev-tax-sub', '월 ' + UI.won(plan.taxMonthly) + '원 · 세전 배당의 ' +
      UI.pct(plan.grossYearly > 0 ? (plan.taxYearly / plan.grossYearly) * 100 : 0, 1));
    UI.text('out-rev-rate', plan.taxTypeLabel);

    UI.text('rev-note',
      '연 배당률 ' + UI.pct(yPct, 2) + '이 유지되고 배당 성장·재투자가 없다고 볼 때, 해마다 ' +
      UI.won(plan.taxYearly) + '원의 세금을 내고도 손에 월 ' + UI.won(plan.targetMonthlyNet) +
      '원(연 ' + UI.won(plan.targetYearlyNet) + '원)이 남는 최소 원금입니다. 실제로는 주가 변동과 배당 삭감 가능성이 있어 목표의 1.2~1.5배 원금을 잡는 편이 안전합니다.');

    // 세전 연배당이 기준선 어디에 있는지 (한 줄 요약)
    var check = plan.threshold;
    if (revBox) {
      revBox.hidden = false;
      var txt;
      if (check.isa) {
        txt = '필요 세전 연배당 ' + UI.shortWon(check.grossYearly) + ' — ISA는 분리과세라 1,000만/2,000만 원 합산에 잡히지 않습니다.';
      } else if (check.comprehensive.exceeded) {
        txt = '필요 세전 연배당 ' + UI.shortWon(check.grossYearly) + '은 종합과세 기준(2,000만 원)을 ' +
          UI.won(check.comprehensive.excess) + '원 넘습니다. 목표를 낮추거나 ISA를 섞는 편이 좋습니다.';
      } else if (check.health.exceeded) {
        txt = '필요 세전 연배당 ' + UI.shortWon(check.grossYearly) + '은 건보료 기준(1,000만 원)을 ' +
          UI.won(check.health.excess) + '원 넘고, 종합과세 기준까지 ' +
          UI.won(check.comprehensive.remaining) + '원 남습니다.';
      } else {
        txt = '필요 세전 연배당 ' + UI.shortWon(check.grossYearly) + '은 두 기준선 아래입니다. 건보료 기준까지 ' +
          UI.won(check.health.remaining) + '원 여유가 있습니다.';
      }
      revBox.textContent = txt;
    }

    // 기준선 게이지
    UI.text('rev-th-gross', '세전 연배당 ' + UI.won(check.grossYearly) + '원');
    var hb = badgeOf(check.health, check.isa);
    paintBadge('rev-th-health-badge', hb.text, hb.variant);
    paintBar('rev-th-health-fill', check.health.ratioPct, barLevel(check.health, check.isa));
    UI.text('rev-th-health-note', thresholdLineNote(check.health, check.isa, 'health', false));
    var cb = badgeOf(check.comprehensive, check.isa);
    paintBadge('rev-th-comp-badge', cb.text, cb.variant);
    paintBar('rev-th-comp-fill', check.comprehensive.ratioPct, barLevel(check.comprehensive, check.isa));
    UI.text('rev-th-comp-note', thresholdLineNote(check.comprehensive, check.isa, 'comp', false));
    UI.text('rev-th-foot', '지역가입자·피부양자는 금융소득 1,000만 원 초과부터 소득월액보험료가 부과되고, 2,000만 원을 넘으면 다른 소득과 합산해 종합과세됩니다. ISA 이익은 9.9% 분리과세로 두 기준선에서 빠집니다.');

    renderWarnings(buildWarnings(plan.account, {
      principal: plan.principalRounded,
      monthly: 0,
      years: 0
    }));

    /* 결과 요약 텍스트·이미지 카드 */
    var periodLabel = plan.period === 'year' ? '연 ' : '월 ';
    var condRev = '목표 ' + periodLabel + '세후 배당 ' + UI.won(plan.period === 'year' ? plan.targetYearlyNet : plan.targetMonthlyNet) +
      '원 · 연 배당률 ' + UI.pct(yPct, 2) + ' · ' + plan.taxTypeLabel;
    lastSummary =
      '[세후지갑 목표 배당금 역산]\n' +
      '조건: ' + condRev + '\n' +
      '· 필요한 투자 원금: ' + UI.won(plan.principalRounded) + '원\n' +
      '· 세전 월배당: ' + UI.won(plan.grossMonthly) + '원\n' +
      '· 연 세금: ' + UI.won(plan.taxYearly) + '원\n' +
      '· 세후 월배당: ' + UI.won(plan.targetMonthlyNet) + '원\n' +
      '· 건보료 기준(1,000만 원) 대비: ' + UI.pct(plan.threshold.health.ratioPct, 1) + '\n' +
      '· 종합과세 기준(2,000만 원) 대비: ' + UI.pct(plan.threshold.comprehensive.ratioPct, 1);
    lastCard = {
      title: '목표 배당금 역산',
      subtitle: condRev,
      headline: {
        label: '필요한 투자 원금',
        value: UI.won(plan.principalRounded) + '원',
        sub: '세전 월배당 ' + UI.won(plan.grossMonthly) + '원 · 연 세금 ' + UI.won(plan.taxYearly) + '원'
      },
      rows: [
        { label: '목표 세후 월배당', value: UI.won(plan.targetMonthlyNet) + '원' },
        { label: '세전 월배당', value: UI.won(plan.grossMonthly) + '원' },
        { label: '연 세금', value: UI.won(plan.taxYearly) + '원' },
        { label: '건보료 기준(1,000만) 대비', value: UI.pct(plan.threshold.health.ratioPct, 1) },
        { label: '종합과세 기준(2,000만) 대비', value: UI.pct(plan.threshold.comprehensive.ratioPct, 1) }
      ],
      notes: [
        '배당률이 유지되고 배당 성장·재투자가 없다는 가정의 계산입니다.',
        '목표의 1.2~1.5배 원금을 잡으면 배당 삭감·주가 변동에 대비할 수 있습니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 배당률·수익률 ---------- */
  function renderYield() {
    var res = Calc.dividendYieldCalc({
      price: val('stock-price'),
      dividendPerPayment: val('dps'),
      payCount: val('pay-count'),
      shares: val('stock-shares'),
      market: selVal('yield-market', 'domestic'),
      currentPrice: val('stock-current-price')
    });

    UI.text('out-yield-market', res.marketLabel + ' · ' + UI.pct(res.taxRatePct, 1));

    if (res.price <= 0 || res.shares <= 0) {
      UI.text('out-yield-rate', '—');
      UI.text('out-yield-rate-sub', '매수가와 보유 수량을 0보다 크게 입력하세요.');
      UI.text('out-annual-dps', '—');
      UI.text('out-annual-dps-sub', '');
      UI.text('out-buy-amount', '—');
      UI.text('out-gross-div', '—');
      UI.text('out-div-tax', '—');
      UI.text('out-div-tax-sub', '');
      UI.text('out-net-div', '—');
      UI.text('out-net-div-sub', '');
      UI.text('out-price-pnl', '—');
      UI.text('out-price-pnl-sub', '');
      UI.text('out-total-return', '—');
      UI.text('out-total-return-net', '—');
      UI.text('yield-note', '매수가와 보유 수량을 입력하면 시가배당률과 세후 배당금을 계산합니다.');
      lastSummary = '';
      lastCard = null;
      return;
    }

    UI.text('out-yield-rate', UI.pct(res.yieldPct, 2));
    UI.text('out-yield-rate-sub', '1주당 연간 배당금 ' + UI.won(res.annualDps) + '원 ÷ 매수가 ' +
      UI.won(res.price) + '원 · 세후 기준 ' + UI.pct(res.netYieldPct, 2));

    UI.text('out-annual-dps', UI.won(res.annualDps) + '원');
    UI.text('out-annual-dps-sub', res.payCount > 1
      ? '1회 ' + UI.won(res.perPayment) + '원 × 연 ' + res.payCount + '회'
      : '연 1회 지급');

    UI.text('out-buy-amount', UI.won(res.buyAmount) + '원');
    UI.text('out-gross-div', UI.won(res.grossDividend) + '원');
    UI.text('out-div-tax', UI.won(res.tax) + '원');
    UI.text('out-div-tax-sub', res.marketLabel + ' ' + UI.pct(res.taxRatePct, 1) + ' 원천징수');
    UI.text('out-net-div', UI.won(res.netDividend) + '원');
    UI.text('out-net-div-sub', '월 평균 ' + UI.won(res.netDividend / 12) + '원');

    if (res.hasPrice) {
      UI.text('out-price-pnl', signedWon(res.pricePnl));
      UI.text('out-price-pnl-sub', '평가금액 ' + UI.won(res.appraisal) + '원 · ' + UI.pct(res.pricePnlPct, 2));
      UI.text('out-total-return', UI.pct(res.totalReturnPct, 2));
      UI.text('out-total-return-net', UI.pct(res.totalReturnNetPct, 2));
    } else {
      UI.text('out-price-pnl', '—');
      UI.text('out-price-pnl-sub', '현재가를 넣으면 계산');
      UI.text('out-total-return', '—');
      UI.text('out-total-return-net', '—');
    }

    var note = '1주당 연간 배당금 ' + UI.won(res.annualDps) + '원 × ' + res.shares + '주 = 세전 ' +
      UI.won(res.grossDividend) + '원, ' + UI.pct(res.taxRatePct, 1) + '를 떼면 ' +
      UI.won(res.netDividend) + '원이 남습니다.';
    note += res.hasPrice
      ? ' 주가 차익 ' + signedWon(res.pricePnl) + '까지 더하면 세전 배당 기준 총수익률은 ' +
        UI.pct(res.totalReturnPct, 2) + ', 세후 배당 기준은 ' + UI.pct(res.totalReturnNetPct, 2) + '입니다.'
      : ' 현재가를 넣으면 주가 차익까지 더한 총수익률을 함께 볼 수 있습니다.';
    UI.text('yield-note', note);

    /* 결과 요약 텍스트·이미지 카드 */
    var condYield = '매수가 ' + UI.won(res.price) + '원 × ' + res.shares + '주 · 1주당 연 배당 ' + UI.won(res.annualDps) + '원 · ' + res.marketLabel;
    lastSummary =
      '[세후지갑 배당률·수익률 계산기]\n' +
      '조건: ' + condYield + '\n' +
      '· 시가배당률(세전): ' + UI.pct(res.yieldPct, 2) + '\n' +
      '· 세후 배당수익률: ' + UI.pct(res.netYieldPct, 2) + '\n' +
      '· 세전 배당금(연): ' + UI.won(res.grossDividend) + '원\n' +
      '· 배당소득세: ' + UI.won(res.tax) + '원\n' +
      '· 세후 실수령 배당금: ' + UI.won(res.netDividend) + '원';
    lastCard = {
      title: '배당률·수익률',
      subtitle: condYield,
      headline: {
        label: '시가배당률 (세전)',
        value: UI.pct(res.yieldPct, 2),
        sub: '세후 ' + UI.pct(res.netYieldPct, 2) + ' · 세후 배당 ' + UI.won(res.netDividend) + '원'
      },
      rows: [
        { label: '1주당 연간 배당금', value: UI.won(res.annualDps) + '원' },
        { label: '매수 금액', value: UI.won(res.buyAmount) + '원' },
        { label: '세전 배당금 (연)', value: UI.won(res.grossDividend) + '원' },
        { label: '배당소득세', value: UI.won(res.tax) + '원' },
        { label: '세후 실수령 배당금', value: UI.won(res.netDividend) + '원' }
      ],
      notes: [
        res.marketLabel + ' 기준 ' + UI.pct(res.taxRatePct, 1) + ' 원천징수로 계산했습니다.',
        '주가 차익은 반영하지 않은 배당만의 수익률입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 배당락일·마지막 매수일 ---------- */
  function renderExDate() {
    var market = selVal('exdate-market', 'kr');
    var res = Calc.dividendExDateCalc({
      recordDate: $('record-date') ? String($('record-date').value || '') : '',
      market: market,
      today: todayISO()
    });

    if (!res.valid) {
      UI.text('out-exdate-market', market === 'us' ? '미국주식 (T+1)' : '국내주식 (T+2)');
      UI.text('out-last-buy', '—');
      UI.text('out-last-buy-sub', '배당기준일을 선택하면 계산합니다.');
      UI.text('out-record-date', '—');
      UI.text('out-record-date-sub', '');
      UI.text('out-ex-date', '—');
      UI.text('out-settlement', '—');
      UI.text('out-days-left', '—');
      UI.text('exdate-note', '배당기준일을 정확한 날짜로 입력하세요. 배당공고의 기준일을 그대로 넣으면 됩니다.');
      UI.text('exdate-caution', '주말만 건너뜁니다. 공휴일·휴장일이 끼면 실제 마감일은 하루 더 앞당겨질 수 있습니다.');
      lastSummary = '';
      lastCard = null;
      return;
    }

    UI.text('out-exdate-market', res.marketLabel);
    UI.text('out-last-buy', koDate(res.lastBuyDate, res.lastBuyWeekday));

    var d = res.daysToLastBuy;
    var left;
    if (d === null) left = '—';
    else if (d > 0) left = 'D-' + d;
    else if (d === 0) left = 'D-DAY (오늘)';
    else left = '지났습니다 (D+' + Math.abs(d) + ')';
    UI.text('out-days-left', left);

    UI.text('out-last-buy-sub', d === null ? '결제 기준 마지막 매수일입니다.'
      : (d > 0
        ? '오늘부터 ' + d + '일 뒤 · 이날까지 매수하면 배당을 받습니다.'
        : (d === 0 ? '오늘이 마지막 매수일입니다.'
          : '이미 지난 날짜입니다. 다음 배당기준일로 다시 계산해 보세요.')));

    UI.text('out-record-date', koDate(res.recordDate, res.recordWeekday));
    UI.text('out-record-date-sub', res.recordAdjusted ? '주말이라 직전 영업일로 계산했습니다' : '');
    UI.text('out-ex-date', koDate(res.exDate, res.exWeekday));
    UI.text('out-settlement', res.settlement);

    var note;
    if (res.market === 'us') {
      note = '미국주식은 2024년 5월 28일부터 T+1 결제입니다. Record Date(' +
        koDate(res.recordDate) + ') 1영업일 전인 ' + koDate(res.exDate, res.exWeekday) +
        '이 배당락일(Ex-Dividend Date)이고, 그 직전 영업일인 ' + koDate(res.lastBuyDate, res.lastBuyWeekday) +
        '까지 매수해야 배당을 받습니다. 2024년 5월 이전에는 배당락일이 2영업일 전이었습니다.';
    } else {
      note = '국내주식은 T+2 결제입니다. 배당기준일(' + koDate(res.recordDate) + ') 2영업일 전인 ' +
        koDate(res.lastBuyDate, res.lastBuyWeekday) + '까지 매수해야 결제일이 기준일과 맞고, ' +
        koDate(res.exDate, res.exWeekday) + ' 배당락일부터는 매도해도 배당을 받습니다.';
    }
    UI.text('exdate-note', note);

    UI.text('exdate-caution', '주말만 건너뛰었습니다. 공휴일·휴장일이 끼면 실제 마감일이 하루 더 앞당겨질 수 있으니, 주문 전 증권사 휴장일 안내와 배당공고를 함께 확인하세요.');

    /* 결과 요약 텍스트·이미지 카드 */
    var condDate = '배당기준일 ' + koDate(res.recordDate) + ' · ' + res.marketLabel;
    lastSummary =
      '[세후지갑 배당락일·마지막 매수일]\n' +
      '조건: ' + condDate + '\n' +
      '· 마지막 매수 가능일: ' + koDate(res.lastBuyDate, res.lastBuyWeekday) + '\n' +
      '· 배당락일: ' + koDate(res.exDate, res.exWeekday) + '\n' +
      '· 결제 주기: ' + res.settlement + '\n' +
      '· 오늘부터: ' + left;
    lastCard = {
      title: '배당락일·마지막 매수일',
      subtitle: condDate,
      headline: {
        label: '마지막 매수 가능일',
        value: koDate(res.lastBuyDate, res.lastBuyWeekday),
        sub: '배당락일 ' + koDate(res.exDate, res.exWeekday) + ' · ' + left
      },
      rows: [
        { label: '배당기준일', value: koDate(res.recordDate, res.recordWeekday) },
        { label: '배당락일', value: koDate(res.exDate, res.exWeekday) },
        { label: '결제 주기', value: res.settlement },
        { label: '오늘부터 마지막 매수일', value: left }
      ],
      notes: [
        '주말만 건너뛰었습니다. 공휴일·휴장일이 끼면 실제 마감일이 하루 더 앞당겨질 수 있습니다.',
        '주문 전 증권사 휴장일 안내와 배당공고를 함께 확인하세요.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function render() {
    var mode = readMode();
    UI.show('panel-forward', mode === 'forward');
    UI.show('panel-reverse', mode === 'reverse');
    UI.show('panel-yield', mode === 'yield');
    UI.show('panel-exdate', mode === 'exdate');

    UI.show('result-forward', mode === 'forward');
    UI.show('result-reverse', mode === 'reverse');
    UI.show('result-yield', mode === 'yield');
    UI.show('result-exdate', mode === 'exdate');

    UI.show('account-field', mode === 'forward');
    UI.show('compare-card', mode === 'forward');
    UI.show('chart-card', mode === 'forward');
    UI.show('rev-card', mode === 'reverse');

    if (mode === 'reverse') renderReverse();
    else if (mode === 'yield') renderYield();
    else if (mode === 'exdate') renderExDate();
    else renderForward();

    if (SHARE) SHARE.syncReco();
  }

  function init() {
    var form = $('div-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    // 배당락일 계산기의 기준일 기본값: 오늘 + 21일
    var recEl = $('record-date');
    if (recEl && !recEl.value) {
      var d = new Date();
      d.setDate(d.getDate() + 21);
      while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
      var mm = d.getMonth() + 1;
      var dd = d.getDate();
      recEl.value = d.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
    }

    ['principal', 'monthly', 'years', 'rev-target', 'stock-price', 'stock-shares', 'dps'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['yield-rate', 'growth-rate', 'rev-yield-rate'].forEach(function (id) {
      UI.bindDecimalInput($(id), render);
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    // 모드·계좌 라디오는 카드 머리말(폼 밖)에도 있어 따로 연결합니다.
    ['mode-forward', 'mode-reverse', 'mode-yield', 'mode-exdate',
      'acc-general', 'acc-general-us', 'acc-isa200', 'acc-isa400'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'dividend.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-dividend-' + SHARE.stamp() + '.png'; },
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
