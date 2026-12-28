/* =========================================================
   주택청약 가점 계산기 & 특별공급 자격·청약저축 공제 체크기 (subscription-score.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.subscriptionScoreCalc 하나로만 합니다.
   - 무주택기간(32) + 부양가족 수(35) + 청약통장 가입기간(17) = 84점
   - 2026년 청약홈 당첨 커트라인으로 서울·수도권·지방 참고 가이드
   - 생애최초·신혼부부·신생아 특별공급 해당 가능성 체크
   - 청약저축 연말정산 소득공제(연 300만 원 한도 40%)와 예상 절세액
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function selected(id) { var el = $(id); return el ? String(el.value) : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  /* ---------- 입력 읽기 ---------- */
  function rateOption() {
    var r = selected('ss-rate');
    return (r && r !== 'auto') ? UI.parse(r) : 0;
  }

  function readInput() {
    return {
      noHouse: selected('ss-nohouse') || 'minor',
      dependents: selected('ss-dependents') || '0',
      account: selected('ss-account') || 'lt6m',
      spouseAccount: selected('ss-spouse') || 'none',
      salary: val('ss-salary'),
      monthlySaving: val('ss-monthly'),
      householder: isChecked('ss-householder'),
      firstHome: isChecked('ss-first'),
      newlywed: isChecked('ss-newlywed'),
      newborn: isChecked('ss-newborn'),
      marginalRatePct: rateOption()
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      noHouse: selected('ss-nohouse') || 'minor',
      deps: selected('ss-dependents') || '0',
      account: selected('ss-account') || 'lt6m',
      spouse: selected('ss-spouse') || 'none',
      salary: String(val('ss-salary')),
      monthly: String(val('ss-monthly')),
      rate: selected('ss-rate') || 'auto',
      householder: isChecked('ss-householder') ? '1' : '0',
      first: isChecked('ss-first') ? '1' : '0',
      newlywed: isChecked('ss-newlywed') ? '1' : '0',
      newborn: isChecked('ss-newborn') ? '1' : '0'
    };
  }

  function applyParams(q) {
    var applied = false;
    if (q.noHouse != null && q.noHouse !== '' && $('ss-nohouse')) {
      var nh = String(q.noHouse);
      var okNh = ['minor', 'lt1', '15'].indexOf(nh) >= 0 ||
        (/^\d+$/.test(nh) && parseInt(nh, 10) >= 1 && parseInt(nh, 10) <= 14);
      if (okNh) { $('ss-nohouse').value = nh; applied = true; }
    }
    if (q.deps != null && q.deps !== '' && $('ss-dependents')) {
      var d = Math.round(UI.parse(q.deps));
      if (d >= 0 && d <= 6) { $('ss-dependents').value = String(d); applied = true; }
    }
    if (q.account != null && q.account !== '' && $('ss-account')) {
      var ac = String(q.account);
      var okAc = ['lt6m', '6m', '15'].indexOf(ac) >= 0 ||
        (/^\d+$/.test(ac) && parseInt(ac, 10) >= 1 && parseInt(ac, 10) <= 14);
      if (okAc) { $('ss-account').value = ac; applied = true; }
    }
    if (q.spouse != null && ['none', 'lt1', '1to2', '2plus'].indexOf(String(q.spouse)) >= 0 && $('ss-spouse')) {
      $('ss-spouse').value = String(q.spouse); applied = true;
    }
    if (q.salary != null && q.salary !== '' && $('ss-salary')) {
      var s = UI.parse(q.salary);
      if (s >= 0) { $('ss-salary').value = UI.won(s); applied = true; }
    }
    if (q.monthly != null && q.monthly !== '' && $('ss-monthly')) {
      var m = UI.parse(q.monthly);
      if (m >= 0) { $('ss-monthly').value = UI.won(m); applied = true; }
    }
    if (q.rate != null && q.rate !== '' && $('ss-rate')) {
      var rk = String(q.rate);
      if (rk === 'auto' || ['6', '15', '24', '35', '38', '42', '45'].indexOf(rk) >= 0) {
        $('ss-rate').value = rk; applied = true;
      }
    }
    [['householder', 'ss-householder'], ['first', 'ss-first'], ['newlywed', 'ss-newlywed'], ['newborn', 'ss-newborn']]
      .forEach(function (pair) {
        if (q[pair[0]] == null || q[pair[0]] === '' || !$(pair[1])) return;
        var s = String(q[pair[0]]);
        $(pair[1]).checked = !(s === '0' || s === 'false' || s === 'no');
        applied = true;
      });
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last) {
      out.salary = String(last.salary);
      out.first = last.firstHome ? '1' : '0';
      out.newlywed = last.newlywed ? '1' : '0';
      out.newborn = last.newborn ? '1' : '0';
    }
    return out;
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

  function setGrade(r) {
    var el = $('out-ss-grade');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      el.classList.remove('badge--isa');
      if (r.total >= 62) el.classList.add('badge--safe');
      else if (r.total >= 45) el.classList.add('badge--isa');
      else if (r.total >= 35) el.classList.add('badge--warn');
      else el.classList.add('badge--over');
    }
    el.textContent = r.verdictLabel;
  }

  function scoreHtml(r) {
    return r.scoreRows.map(function (row) {
      var pct = Math.round(row.score / row.max * 100);
      return '<tr><td>' + UI.escape(row.label) + '</td><td><strong>' + row.score + '점</strong></td><td>' + row.max + '점</td>' +
        '<td>' + pct + '%</td>' +
        '<td style="min-width:110px"><div class="threshold__bar" style="margin:0"><span class="threshold__fill" style="width:' + pct + '%"></span></div></td>' +
        '<td>' + UI.escape(row.detail) + '</td></tr>';
    }).join('') +
      '<tr class="is-highlight"><td>합계</td><td><strong>' + r.total + '점</strong></td><td>84점</td><td>' +
      Math.round(r.pctOfMax) + '%</td><td style="min-width:110px"><div class="threshold__bar" style="margin:0"><span class="threshold__fill" style="width:' + Math.round(r.pctOfMax) + '%"></span></div></td>' +
      '<td>' + UI.escape(r.verdictLabel) + '</td></tr>';
  }

  function guideHtml(r) {
    var rows = r.guides.map(function (g) {
      return '<tr><td>' + UI.escape(g.label) + '</td><td>' + g.median + '점</td><td>' + g.low + '~' + g.high + '점</td>' +
        '<td>' + UI.escape(g.statusText) + '</td></tr>';
    }).join('');
    rows += '<tr><td>지방</td><td>지역별 29~52점</td><td>—</td><td>' +
      UI.escape(r.total >= 45 ? '도전 가능' : (r.total >= 35 ? '하위권' : '어려움')) + '</td></tr>';
    return rows;
  }

  function specialHtml(r) {
    return r.special.map(function (sp) {
      var badgeClass = sp.status === 'eligible' ? 'badge--safe' : (sp.status === 'check' ? 'badge--warn' : 'badge--isa');
      var head = '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px">' +
        '<strong style="font-size:.95rem">' + UI.escape(sp.label) + '</strong>' +
        '<span class="badge ' + badgeClass + '" style="margin-left:0">' + UI.escape(sp.statusLabel) + '</span></div>';
      if (!sp.checked) {
        return '<div style="padding:12px 14px;border:1px solid var(--line-soft);border-radius:8px;margin-bottom:8px">' +
          head + '<p class="result-note" style="margin:0">체크하면 이 특별공급의 요건을 항목별로 점검합니다.</p></div>';
      }
      var items = sp.items.map(function (it) {
        var mark = it.ok === true ? '✓' : (it.ok === false ? '✗' : '·');
        return '<li style="margin:0 0 3px">' + mark + ' ' + UI.escape(it.text) + '</li>';
      }).join('');
      return '<div style="padding:12px 14px;border:1px solid var(--line-soft);border-radius:8px;margin-bottom:8px">' +
        head + '<ul class="assumptions" style="font-size:.86rem;margin:0 0 6px">' + items + '</ul>' +
        (sp.note ? '<p class="table-note" style="margin:0">' + UI.escape(sp.note) + '</p>' : '') + '</div>';
    }).join('');
  }

  function savingsNote(r) {
    if (r.salaryEmpty) return '총급여를 입력하면 청약저축 소득공제액과 예상 절세액이 계산됩니다.';
    if (r.salaryOver) return '총급여가 7,000만 원을 넘어 청약저축 소득공제 대상이 아닙니다.';
    if (!r.houseOk) return '무주택 세대주(또는 세대주의 배우자)가 아니어서 청약저축 소득공제를 받을 수 없습니다.';
    if (r.monthlySaving <= 0) return '월 납입액을 입력하면 연 300만 원 한도 40% 소득공제액이 계산됩니다.';
    var msg = '연 납입액 ' + wonText(r.annualPaid) + ' 가운데 ' + wonText(r.eligibleAnnual) + '이 공제 대상(연 300만 원 한도)이고, 40%인 ' +
      wonText(r.deductible) + '을 소득공제합니다. 한계세율 ' + pctText(r.taxSave.effectivePct, 1) + '(소득세 ' + pctText(r.marginalRatePct, 0) +
      ' + 지방소득세)을 적용하면 예상 절세액은 ' + wonText(r.taxSave.total) + '입니다.';
    if (r.monthlySaving > r.monthlyLimit) msg += ' 월 25만 원을 넘는 ' + wonText(r.monthlySaving - r.monthlyLimit) + '은 공제 대상이 아닙니다.';
    return msg;
  }

  function summaryText(r) {
    var base = '청약 가점은 무주택기간 ' + r.noHouse.score + '점 + 부양가족 ' + r.dependents.score + '점 + 청약통장 ' + r.accountScore +
      '점 = ' + r.total + '점(84점 만점)입니다. ' + r.verdictLabel + ' 수준입니다.';
    if (!r.savingsEligible || r.salaryEmpty) return base;
    return base + ' 청약저축은 연 ' + wonText(r.eligibleAnnual) + '이 공제 대상이어서 소득공제 ' + wonText(r.deductible) +
      ', 예상 절세액 ' + wonText(r.taxSave.total) + '입니다.';
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r) { lastSummary = ''; lastCard = null; return; }
    var cond = '무주택 ' + r.noHouse.label + ' · 부양가족 ' + r.dependents.label + ' · 통장 ' + r.account.label +
      (r.spouseBonus > 0 ? ' + 배우자 ' + r.spouseBonus + '점' : '');
    lastSummary =
      '[세후지갑 주택청약 가점·청약저축 공제]\n' +
      '조건: ' + cond + '\n' +
      '· 청약 가점: ' + r.total + '점 / 84점 (' + r.verdictLabel + ')\n' +
      '  - 무주택기간 ' + r.noHouse.score + '/32 · 부양가족 ' + r.dependents.score + '/35 · 청약통장 ' + r.accountScore + '/17\n' +
      '· 청약저축 소득공제: ' + wonText(r.deductible) + ' · 예상 절세액 ' + wonText(r.taxSave.total) + ' (한계세율 ' + pctText(r.taxSave.effectivePct, 1) + ')\n' +
      '· 특별공급: ' + (r.special.filter(function (s) { return s.checked; }).map(function (s) { return s.label + ' ' + s.statusLabel; }).join(', ') || '해당 없음');

    lastCard = {
      title: '주택청약 가점·청약저축 공제',
      subtitle: cond,
      headline: {
        label: '청약 가점 총점',
        value: r.total + '점',
        sub: '84점 만점 · ' + r.verdictLabel + ' · 청약저축 소득공제 ' + wonText(r.deductible)
      },
      rows: [
        { label: '무주택기간', value: r.noHouse.score + '점 / 32점 · ' + r.noHouse.label },
        { label: '부양가족 수', value: r.dependents.score + '점 / 35점 · ' + r.dependents.label },
        { label: '청약통장 가입기간', value: r.accountScore + '점 / 17점 · ' + r.account.label },
        { label: '청약 가점 총점', value: r.total + '점 / 84점' },
        { label: '청약저축 연 납입액(공제 대상)', value: wonText(r.eligibleAnnual) },
        { label: '예상 소득공제 (40%)', value: wonText(r.deductible) },
        { label: '예상 절세액', value: wonText(r.taxSave.total) }
      ],
      notes: [
        '주택공급에 관한 규칙 별표 1 가점제 적용기준(2024.12.18 개정) 기준입니다. 점수는 입주자모집공고일 기준으로 산정합니다.',
        '청약저축 소득공제는 총급여 7,000만 원 이하 무주택 세대주·배우자, 연 300만 원 한도 40%입니다(2026년 귀속).'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    var input = readInput();
    var r = Calc.subscriptionScoreCalc(input);
    last = r;

    setGrade(r);
    UI.text('out-ss-total', r.total + '점');
    UI.text('out-ss-hero-sub', '84점 만점 중 ' + r.total + '점 (무주택 ' + r.noHouse.score + ' + 부양가족 ' + r.dependents.score +
      ' + 통장 ' + r.accountScore + ') · ' + r.verdictLabel);

    UI.html('ss-score-body', scoreHtml(r));
    UI.html('ss-guide-body', guideHtml(r));
    UI.text('ss-guide-note', '2026년 청약홈 당첨자 발표 기준(해당지역 1순위·가점제 주택형) 중간값과 30~70% 구간입니다. ' + r.guideLocalNote +
      ' 같은 점수라도 단지·분양가·경쟁률에 따라 당첨 여부가 달라집니다.');
    UI.html('ss-special-list', specialHtml(r));

    UI.text('out-ss-deduct', r.savingsEligible ? wonText(r.deductible) : '0원');
    UI.text('out-ss-taxsave', r.savingsEligible ? wonText(r.taxSave.total) : '0원');
    UI.text('out-ss-eligible', wonText(r.eligibleAnnual) + ' / ' + wonText(r.annualLimit));
    UI.text('out-ss-limit', '월 ' + wonText(r.monthlyLimit) + ' · 연 ' + wonText(r.annualLimit));
    UI.text('out-ss-rate', pctText(r.taxSave.effectivePct, 1) + ' (' + (r.marginalRateSource === 'auto' ? '자동 추정' : '직접 선택') + ')');
    UI.text('out-ss-monthly', wonText(r.monthlySaving));
    UI.text('ss-savings-note', savingsNote(r));
    UI.text('ss-summary', summaryText(r));

    listWarnings('ss-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('ss-form')) return;

    ['ss-salary', 'ss-monthly'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var form = $('ss-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'subscription-score.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-subscription-score-' + SHARE.stamp() + '.png'; },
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
