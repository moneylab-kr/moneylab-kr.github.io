/* =========================================================
   4대보험료 비교 — 직장인 vs 지역가입자 vs 개인사업자 (four-insurance.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.fourInsuranceCalc 하나로만 합니다.
   입력값 → 근로자·사업주·회사 합계·지역가입자·개인사업자 월·연 보험료 비교, 결과 카드·공유.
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
  function currentBasis() {
    return isChecked('fi-basis-annual') ? 'annual' : 'monthly';
  }

  function readInput() {
    return {
      basis: currentBasis(),
      amount: val('fi-amount'),
      nonTaxable: val('fi-nontaxable'),
      dependents: val('fi-dependents'),
      industry: selected('fi-industry'),
      size: selected('fi-size'),
      durunuri: isChecked('fi-durunuri'),
      year: isChecked('fi-year-2027') ? 2027 : 2026,
      empPlan: isChecked('fi-empplan'),
      hasEmployees: isChecked('fi-staff-one')
    };
  }

  function contextParams() {
    return {
      basis: currentBasis(),
      amount: String(val('fi-amount')),
      nontax: String(val('fi-nontaxable')),
      deps: String(val('fi-dependents')),
      industry: selected('fi-industry'),
      size: selected('fi-size'),
      durunuri: isChecked('fi-durunuri') ? '1' : '0',
      year: isChecked('fi-year-2027') ? '2027' : '2026',
      empplan: isChecked('fi-empplan') ? '1' : '0',
      staff: isChecked('fi-staff-one') ? '1' : '0'
    };
  }

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  var BASIS_IDS = ['fi-basis-monthly', 'fi-basis-annual'];
  var YEAR_IDS = ['fi-year-2026', 'fi-year-2027'];
  var STAFF_IDS = ['fi-staff-none', 'fi-staff-one'];

  function applyParams(q) {
    var applied = false;
    if (q.basis === 'monthly' || q.basis === 'annual') {
      checkOnly(BASIS_IDS, q.basis === 'annual' ? 'fi-basis-annual' : 'fi-basis-monthly');
      applied = true;
    }
    if (q.amount != null && q.amount !== '') { var v = UI.parse(q.amount); if (v >= 0) { $('fi-amount').value = UI.won(v); applied = true; } }
    if (q.nontax != null && q.nontax !== '') { var v2 = UI.parse(q.nontax); if (v2 >= 0) { $('fi-nontaxable').value = UI.won(v2); applied = true; } }
    if (q.deps != null && q.deps !== '' && $('fi-dependents')) {
      var d = String(Math.round(UI.parse(q.deps)));
      if (['0', '1', '2', '3', '4', '5'].indexOf(d) >= 0) { $('fi-dependents').value = d; applied = true; }
    }
    if (q.industry != null && q.industry !== '' && $('fi-industry')) {
      var key = String(q.industry);
      if (Calc.fourInsIndustryOf(key).key === key) { $('fi-industry').value = key; applied = true; }
    }
    if (q.size != null && q.size !== '' && $('fi-size')) {
      var sk = String(q.size);
      if (Calc.fourInsSizeOf(sk).key === sk) { $('fi-size').value = sk; applied = true; }
    }
    if (q.year === '2026' || q.year === '2027') {
      checkOnly(YEAR_IDS, q.year === '2027' ? 'fi-year-2027' : 'fi-year-2026');
      applied = true;
    }
    if (q.staff === '1' || q.staff === '0') {
      checkOnly(STAFF_IDS, q.staff === '1' ? 'fi-staff-one' : 'fi-staff-none');
      applied = true;
    }
    [['durunuri', 'fi-durunuri'], ['empplan', 'fi-empplan']].forEach(function (pair) {
      if (q[pair[0]] != null && q[pair[0]] !== '' && $(pair[1])) {
        var s = String(q[pair[0]]);
        $(pair[1]).checked = !(s === '0' || s === 'no' || s === 'false');
        applied = true;
      }
    });
    syncBasis();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.amount = lastInput.amount;
      out.basis = lastInput.basis;
      if (lastInput.basis === 'monthly') out.annual = lastInput.amount * 12;
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 2 : d); }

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

  function syncBasis() {
    var annual = currentBasis() === 'annual';
    var label = $('fi-amount-label');
    var unit = $('fi-amount-unit');
    var hint = $('fi-amount-hint');
    if (label) label.textContent = annual ? '연간 사업소득' : '월 보수액 (세전)';
    if (unit) unit.textContent = annual ? '원 / 년' : '원 / 월';
    if (hint) {
      hint.textContent = annual
        ? '지역가입자·개인사업자 열에는 이 금액을 연소득으로 그대로 넣고, 직장인 열에는 12로 나눈 월평균에서 비과세액을 뺀 보수월액을 넣습니다.'
        : '월급 총액입니다. 비과세 식대·차량유지비를 빼고 계산합니다. 연간 사업소득으로 바꾸면 지역가입자·개인사업자 비교가 연 소득 기준이 됩니다.';
    }
    var planRow = $('fi-empplan-field');
    if (planRow) planRow.style.opacity = (isChecked('fi-year-2027')) ? '1' : '0.55';
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    var c = lastInput;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var basisText = c.basis === 'annual'
      ? '연 사업소득 ' + wonText(r.annualIncome)
      : '월 보수액 ' + wonText(r.monthlyIncome) + ' · 비과세 ' + wonText(r.nonTaxable) + ' 제외';
    var cond = r.year + '년 기준 · ' + basisText + ' · 피부양자 ' + c.dependents + '명 · ' +
      r.industryLabel + ' 산재 ' + r.accidentPct + '%' + (c.durunuri ? ' · 두루누리' : '');

    lastSummary =
      '[세후지갑 4대보험료 비교]\n' +
      '조건: ' + cond + '\n' +
      '· 직장인 근로자 부담: 월 ' + wonText(r.employee.total) + ' (연 ' + wonText(r.employee.annual) + ')\n' +
      '· 직장인 사업주 부담: 월 ' + wonText(r.employer.total) + ' (연 ' + wonText(r.employer.annual) + ')\n' +
      '· 회사 포함 총액: 월 ' + wonText(r.combined.total) + ' (연 ' + wonText(r.combined.annual) + ')\n' +
      '· 지역가입자(프리랜서): 월 ' + wonText(r.regional.total) + ' (연 ' + wonText(r.regional.annual) + ')\n' +
      '· 개인사업자' + (r.sole.hasEmployees ? '(직원 1명)' : '(직원 없음)') + ': 월 ' + wonText(r.sole.total) + ' (연 ' + wonText(r.sole.annual) + ')';

    lastCard = {
      title: '4대보험료 비교',
      subtitle: cond,
      headline: {
        label: '직장인 근로자 월 부담 (' + r.year + '년)',
        value: wonText(r.employee.total),
        sub: '실효 ' + pctText(r.employee.ratePct) + ' · 회사 포함 월 ' + wonText(r.combined.total)
      },
      rows: [
        { label: '국민연금', value: wonText(r.employee.pension) },
        { label: '건강보험', value: wonText(r.employee.health) },
        { label: '장기요양', value: wonText(r.employee.ltc) },
        { label: '고용보험', value: wonText(r.employee.employment) },
        { label: '사업주 부담', value: wonText(r.employer.total) },
        { label: '회사 포함 총액', value: wonText(r.combined.total) },
        { label: '지역가입자', value: wonText(r.regional.total) },
        { label: '개인사업자', value: wonText(r.sole.total) }
      ],
      notes: [
        r.year + '년 요율: 국민연금 ' + r.rates.pensionPct + '% · 건강보험 ' + r.rates.healthPct + '% · 장기요양 건강보험료의 ' + r.rates.ltcPctOfHealth + '% · 고용보험(실업급여) ' + r.rates.unempPct + '% · 산재 ' + r.accidentPct + '%',
        '지역가입자 건강보험은 소득분만 반영(재산보험료 제외), 개인사업자는 직원 없음=지역가입자·직원 1명=대표 전액+직원 사업주 부담 기준입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 비교표 ---------- */
  function optionNote(key) {
    if (key === 'employee') return '월급에서 공제';
    if (key === 'employer') return '회사가 별도 부담(산재 포함)';
    if (key === 'combined') return '근로자 + 사업주';
    if (key === 'regional') return '국민연금·건강보험·장기요양 전액';
    return '대표 전액 + 직원 1명 사업주 부담';
  }

  function render() {
    var input = readInput();
    var r = Calc.fourInsuranceCalc(input);
    last = r;
    lastInput = input;

    UI.text('out-fi-label',
      r.year + '년 기준 · ' + (r.basis === 'annual'
        ? '연 사업소득 ' + UI.shortWon(r.annualIncome)
        : '월 보수액 ' + UI.shortWon(r.monthlyIncome)));

    if (!r.valid) {
      UI.text('out-fi-total', '—');
      UI.text('out-fi-badge', '—');
      UI.text('out-fi-sub', '월 보수액(또는 연간 사업소득)을 입력하면 직장인·지역가입자·개인사업자의 4대보험료를 비교합니다.');
      ['out-fi-pension', 'out-fi-health', 'out-fi-ltc', 'out-fi-emp', 'out-fi-employer',
        'out-fi-combined', 'out-fi-regional', 'out-fi-sole'].forEach(function (id) { UI.text(id, '—'); });
      UI.html('fi-compare-body', '');
      UI.html('fi-detail-body', '');
      UI.text('fi-note', '2026·2027년 4대보험 요율과 산재보험 업종별 요율을 반영해 근로자·사업주·지역가입자·개인사업자를 비교합니다.');
      listWarnings('fi-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    UI.text('out-fi-total', wonText(r.employee.total));
    UI.text('out-fi-badge', '실효 ' + pctText(r.employee.ratePct) + ' · 회사 포함 ' + UI.shortWon(r.combined.total));
    UI.text('out-fi-sub',
      '국민연금 ' + wonText(r.employee.pension) + ' · 건강보험 ' + wonText(r.employee.health) +
      ' · 장기요양 ' + wonText(r.employee.ltc) + ' · 고용보험 ' + wonText(r.employee.employment) +
      ' · 연 ' + wonText(r.employee.annual));

    UI.text('out-fi-pension', wonText(r.employee.pension));
    UI.text('out-fi-health', wonText(r.employee.health));
    UI.text('out-fi-ltc', wonText(r.employee.ltc));
    UI.text('out-fi-emp', wonText(r.employee.employment));
    UI.text('out-fi-employer', wonText(r.employer.total));
    UI.text('out-fi-combined', wonText(r.combined.total));
    UI.text('out-fi-regional', wonText(r.regional.total));
    UI.text('out-fi-sole', wonText(r.sole.total));

    var compareRows = r.options.map(function (o) {
      var cls = o.key === 'employee' ? ' class="is-highlight"' : '';
      return '<tr' + cls + '><td>' + UI.escape(o.label) + '</td><td>' + UI.escape(wonText(o.monthly)) +
        '</td><td>' + UI.escape(wonText(o.annual)) + '</td><td>' + UI.escape(o.key === 'sole'
          ? (r.sole.hasEmployees ? '대표 ' + wonText(r.sole.representative.total) + ' + 직원 사업주 ' + wonText(r.sole.staffEmployer.total) : '지역가입자와 같음(고용·산재 임의)')
          : optionNote(o.key)) + '</td></tr>';
    }).join('');
    UI.html('fi-compare-body', compareRows);

    var rows = [
      ['국민연금', 'pension'], ['건강보험', 'health'], ['장기요양', 'ltc'],
      ['고용보험 (실업급여)', 'employment'], ['고용안정·직능 (사업주)', 'stab'], ['산재보험 (사업주)', 'accident']
    ];
    var detail = rows.map(function (pair) {
      var key = pair[1];
      var cells = r.options.map(function (o) {
        var v = o.items[key] || 0;
        return '<td>' + UI.escape(v ? wonText(v) : '—') + '</td>';
      }).join('');
      return '<tr><td>' + UI.escape(pair[0]) + '</td>' + cells + '</tr>';
    }).join('');
    var supportCells = r.options.map(function (o) {
      var v = o.items.support || 0;
      return '<td>' + UI.escape(v ? '−' + wonText(Math.abs(v)) : '—') + '</td>';
    }).join('');
    detail += '<tr><td>두루누리 지원 (차감)</td>' + supportCells + '</tr>';
    detail += '<tr style="font-weight:750"><td>월 합계</td>' + r.options.map(function (o) {
      return '<td>' + UI.escape(wonText(o.monthly)) + '</td>';
    }).join('') + '</tr>';
    detail += '<tr><td>연 합계</td>' + r.options.map(function (o) {
      return '<td>' + UI.escape(wonText(o.annual)) + '</td>';
    }).join('') + '</tr>';
    UI.html('fi-detail-body', detail);

    var noteParts = [];
    if (r.basis === 'annual') {
      noteParts.push('연간 사업소득 ' + UI.shortWon(r.annualIncome) + ' 기준입니다. 직장인 비교 열은 월평균 ' + wonText(r.monthlyIncome) +
        '에서 비과세 ' + wonText(r.nonTaxable) + '를 뺀 보수월액 ' + wonText(r.monthlyBase) + '으로 계산했습니다.');
    } else {
      noteParts.push('월 보수액 ' + wonText(r.monthlyIncome) + '에서 비과세 ' + wonText(r.nonTaxable) + '를 뺀 보수월액 ' +
        wonText(r.monthlyBase) + ' 기준입니다.' + (r.pensionBase ? ' 국민연금 기준소득월액은 ' + wonText(r.pensionBase) + '입니다.' : ''));
    }
    noteParts.push('지역가입자·직원 없는 개인사업자는 국민연금 ' + pctText(r.rates.pensionPct) + ' + 건강보험 ' + pctText(r.rates.healthPct) +
      ' + 장기요양 ' + pctText(r.rates.ltcPctOfHealth) + '를 전액 본인이 냅니다(재산보험료 별도).');
    if (r.sole.hasEmployees) {
      noteParts.push('개인사업자(직원 1명) 열은 대표 본인 사업장가입자 전액(' + wonText(r.sole.representative.total) +
        ')과 같은 보수의 직원 1명에 대한 사업주 부담(' + wonText(r.sole.staffEmployer.total) + ')을 합한 금액입니다.');
    }
    if (r.durunuriApplied) {
      noteParts.push('두루누리 지원으로 근로자 월 ' + wonText(r.support.employee) + ', 사업주 월 ' + wonText(r.support.employer) +
        '을 덜 냅니다(지원 기준보수 ' + wonText(r.support.base) + ', 230만 원 상한).');
    }
    UI.text('fi-note', noteParts.join(' '));
    listWarnings('fi-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('fi-form')) return;

    ['fi-amount', 'fi-nontaxable'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });
    var form = $('fi-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    var basisIds = BASIS_IDS.concat(YEAR_IDS);
    basisIds.forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', function () { syncBasis(); render(); });
    });
    ['fi-industry', 'fi-size', 'fi-dependents'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'four-insurance.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-four-insurance-' + SHARE.stamp() + '.png'; },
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

    syncBasis();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
