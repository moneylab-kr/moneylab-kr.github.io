/* =========================================================
   배당 계산기 페이지 로직
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var ACCOUNT_IDS = { general: 'acc-general', isa200: 'acc-isa200', isa400: 'acc-isa400' };
  var ACCOUNT_ORDER = ['general', 'isa200', 'isa400'];

  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }

  function readAccount() {
    if (checked(ACCOUNT_IDS.isa400)) return 'isa400';
    if (checked(ACCOUNT_IDS.isa200)) return 'isa200';
    return 'general';
  }

  function isReverse() { return checked('mode-reverse'); }

  /* ---------- 경고 문구 ---------- */
  function buildWarnings(account, input) {
    var out = [];
    if (!account || account === 'general') return out;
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
    if (input.account === 'general') {
      var best = cmp.isa400.taxTotal <= cmp.isa200.taxTotal ? 'isa400' : 'isa200';
      var bestSave = cmp.general.taxTotal - cmp[best].taxTotal;
      UI.text('out-isa-saving', UI.won(bestSave) + '원');
      UI.text('out-isa-saving-note',
        '지금 조건에서 ISA(' + Calc.ACCOUNTS[best].label + ')로 운용하면 일반계좌보다 세금을 ' +
        UI.won(bestSave) + '원 덜 냅니다. 위 표에서 계좌를 바꿔 확인해 보세요.');
    } else {
      UI.text('out-isa-saving', UI.won(save.taxSaving) + '원');
      UI.text('out-isa-saving-note',
        '일반계좌로 같은 투자를 했다면 세금 ' + UI.won(cmp.general.taxTotal) + '원, ' +
        Calc.ACCOUNTS[input.account].label + '은 ' + UI.won(mine.taxTotal) + '원입니다. ' +
        '세후 배당은 ' + UI.won(save.dividendExtra) + '원 더 많습니다.');
    }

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
  }

  /* ---------- 역산(목표 월배당) ---------- */
  function renderReverse() {
    var targetMonthly = val('rev-target');
    var yPct = val('rev-yield-rate');
    var account = readAccount();

    if (targetMonthly <= 0 || yPct <= 0) {
      UI.text('out-required', '—');
      UI.text('out-required-sub', '목표 월배당과 연 배당률을 입력하세요.');
      UI.html('rev-body', '');
      UI.text('rev-note', '목표 월 세후 배당금과 연 배당률을 0보다 크게 입력하면 필요한 투자 원금을 계산합니다.');
      return;
    }

    var results = {};
    var rows = ACCOUNT_ORDER.map(function (key) {
      var r = Calc.requiredPrincipal({ targetMonthlyNet: targetMonthly, annualYieldPct: yPct, account: key });
      results[key] = r;
      var hl = key === account ? ' class="is-highlight"' : '';
      return '<tr' + hl + '><td>' + UI.escape(Calc.ACCOUNTS[key].label) + '</td>' +
        '<td>' + UI.won(r.principalRounded) + '</td>' +
        '<td>' + UI.won(r.grossMonthly) + '</td>' +
        '<td>' + UI.won(r.taxYearly) + '</td></tr>';
    }).join('');
    UI.html('rev-body', rows);

    var mine = results[account];
    UI.text('out-required', UI.won(mine.principalRounded) + '원');
    UI.text('out-required-sub',
      '연 배당률 ' + UI.pct(yPct, 2) + ' · ' + Calc.ACCOUNTS[account].label +
      ' 기준 · 세전 월배당 ' + UI.won(mine.grossMonthly) + '원 필요');

    UI.text('rev-note',
      '연 배당률 ' + UI.pct(yPct, 2) + '이 유지되고 배당 성장·재투자가 없다고 볼 때, 해마다 ' +
      UI.won(mine.taxYearly) + '원의 세금을 내고도 손에 ' + UI.won(mine.targetMonthlyNet) +
      '원이 남는 최소 원금입니다. 실제로는 주가 변동과 배당 삭감 가능성이 있어 여유를 두는 편이 좋습니다.');

    renderWarnings(buildWarnings(account, {
      principal: mine.principalRounded,
      monthly: 0,
      years: 0
    }));
  }

  function render() {
    var reverse = isReverse();
    UI.show('panel-forward', !reverse);
    UI.show('panel-reverse', reverse);
    UI.show('result-forward', !reverse);
    UI.show('result-reverse', reverse);
    UI.show('compare-card', !reverse);
    UI.show('chart-card', !reverse);
    UI.show('rev-card', reverse);
    if (reverse) renderReverse();
    else renderForward();
  }

  function init() {
    var form = $('div-form');
    if (!form || typeof Calc === 'undefined' || typeof UI === 'undefined') return;

    ['principal', 'monthly', 'years', 'rev-target'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    ['yield-rate', 'growth-rate', 'rev-yield-rate'].forEach(function (id) {
      UI.bindDecimalInput($(id), render);
    });

    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    // 모드·계좌 라디오는 카드 머리말(폼 밖)에도 있어 따로 연결합니다.
    ['mode-forward', 'mode-reverse', 'acc-general', 'acc-isa200', 'acc-isa400'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
