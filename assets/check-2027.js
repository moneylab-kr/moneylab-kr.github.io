/* =========================================================
   '2027 내 돈 뭐 바뀌지?' 1분 진단기 (check-2027.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.check2027Calc 로만 합니다.
   - 소득·고용(직장인·프리랜서·최저임금·구직) × 주거(월세·1주택·생애최초·기타) × 추가 체크
   - 2027-01-01 시행 기준, 2026년 제도·요율과 비교. 법률 제22178호(지방세특례제한법) 반영.
   - 아동수당법 개정안(대안 2224172) 의결 대기·근로장려금 세부 산식 확정 전·실업급여 조건부는 합계 제외.
   - 상단 예시 프리셋 칩(직장인·월세 / 최저임금 / 프리랜서 / 1주택자 / 생애최초+전기차 / 청년·월세):
     입력칸을 채운 뒤 render() → Calc.check2027Calc 로 계산합니다(계산식은 calc-core 그대로).
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }
  function radioVal(name, fallback) {
    var list = document.getElementsByName(name);
    for (var i = 0; i < list.length; i++) if (list[i].checked) return list[i].value;
    return fallback;
  }
  function strVal(id) { return $(id) ? String($(id).value == null ? '' : $(id).value) : ''; }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;

  var JOB_TEXT = {
    employee: { label: '연봉 (세전)', unit: '원 / 년', hint: '세전 연봉입니다. 4대보험은 비과세 식대 월 20만 원을 빼고 계산합니다(4대보험료 비교 계산기와 동일).' },
    freelance: { label: '연 소득 (세전 지급액)', unit: '원 / 년', hint: '2027년 1월 1일 이후 지급받는 금액 기준입니다. 3.3%→2.2% 원천징수 변화를 계산하며, 5월 종합소득세로 정산하는 선납금입니다.' },
    minwage: { label: '', unit: '', hint: '' },
    jobseeker: { label: '', unit: '', hint: '' }
  };
  var JOB_NOTE = {
    minwage: '<p style="margin:0">2027년 최저임금 시급 10,700원(고용노동부 고시 제2026-60호) · 주 40시간·월 209시간 기준 월 환산 2,236,300원(2026년 10,320원·2,156,880원). 세전 인상분과 4대보험 요율 인상분을 함께 계산합니다.</p>',
    jobseeker: '<p style="margin:0">2027년 이직자 기준 실업급여 1일 상한 70,568원·하한 68,480원(2026년 68,100원·66,048원). 180일 이상 고용보험 가입·비자발적 이직 등 요건을 충족해야 하고 급여일수에 따라 금액이 달라 합계에서 제외합니다.</p>'
  };
  var HOUSING_NOTE = {
    other: '<p style="margin:0">부모님 집·기타 주거는 이 진단에서 세금·공제 변화를 계산하지 않습니다. 소득·고용 변화와 추가 체크 항목만 반영합니다.</p>'
  };

  function signedWon(n) {
    if (!n) return '0원';
    return (n > 0 ? '+' : '') + UI.won(n) + '원';
  }

  function currentInput() {
    return {
      job: radioVal('c7-job', 'employee'),
      income: val('c7-income'),
      housing: radioVal('c7-housing', 'rent'),
      rent: val('c7-rent'),
      price: val('c7-price'),
      youth: isChecked('c7-youth'),
      under40: isChecked('c7-under40'),
      eitc: isChecked('c7-eitc'),
      eitcHousehold: strVal('c7-eitc-household') || 'singleEarner',
      ev: isChecked('c7-ev'),
      child: isChecked('c7-child')
    };
  }

  function syncVisibility() {
    var job = radioVal('c7-job', 'employee');
    var housing = radioVal('c7-housing', 'rent');
    var incomeWrap = $('c7-income-wrap');
    if (incomeWrap) incomeWrap.hidden = !(job === 'employee' || job === 'freelance');
    if (JOB_TEXT[job]) {
      if ($('c7-income-label')) $('c7-income-label').textContent = JOB_TEXT[job].label || '연봉 (세전)';
      if ($('c7-income-unit')) $('c7-income-unit').textContent = JOB_TEXT[job].unit || '원 / 년';
      if ($('c7-income-hint') && JOB_TEXT[job].hint) $('c7-income-hint').textContent = JOB_TEXT[job].hint;
    }
    var jobNote = $('c7-job-note');
    if (jobNote) {
      if (JOB_NOTE[job]) { jobNote.hidden = false; jobNote.innerHTML = JOB_NOTE[job]; }
      else { jobNote.hidden = true; jobNote.innerHTML = ''; }
    }
    if ($('c7-rent-wrap')) $('c7-rent-wrap').hidden = housing !== 'rent';
    if ($('c7-price-wrap')) $('c7-price-wrap').hidden = housing !== 'house';
    if ($('c7-first-wrap')) $('c7-first-wrap').hidden = housing !== 'first';
    var hNote = $('c7-housing-note');
    if (hNote) {
      if (HOUSING_NOTE[housing]) { hNote.hidden = false; hNote.innerHTML = HOUSING_NOTE[housing]; }
      else { hNote.hidden = true; hNote.innerHTML = ''; }
    }
    if ($('c7-eitc-wrap')) $('c7-eitc-wrap').hidden = !isChecked('c7-eitc');
  }

  function contextParams() {
    var i = currentInput();
    return {
      job: i.job, income: String(Math.round(i.income)), housing: i.housing,
      rent: String(Math.round(i.rent)), price: String(Math.round(i.price)),
      youth: i.youth ? '1' : '0', under40: i.under40 ? '1' : '0',
      eitc: i.eitc ? '1' : '0', hh: i.eitcHousehold, ev: i.ev ? '1' : '0', child: i.child ? '1' : '0'
    };
  }

  function setRadio(name, v) {
    var list = document.getElementsByName(name);
    for (var i = 0; i < list.length; i++) if (list[i].value === v) { list[i].checked = true; return true; }
    return false;
  }
  function setCheck(id, v) {
    var el = $(id);
    if (!el) return false;
    el.checked = (String(v) === '1' || String(v) === 'true');
    return true;
  }

  function applyParams(q) {
    var applied = false;
    if (q.job === 'employee' || q.job === 'freelance' || q.job === 'minwage' || q.job === 'jobseeker') { if (setRadio('c7-job', q.job)) applied = true; }
    if (q.income != null && q.income !== '' && $('c7-income')) { $('c7-income').value = UI.won(Math.max(0, UI.parse(q.income))); applied = true; }
    if (q.housing === 'rent' || q.housing === 'house' || q.housing === 'first' || q.housing === 'other') { if (setRadio('c7-housing', q.housing)) applied = true; }
    if (q.rent != null && q.rent !== '' && $('c7-rent')) { $('c7-rent').value = UI.won(Math.max(0, UI.parse(q.rent))); applied = true; }
    if (q.price != null && q.price !== '' && $('c7-price')) { $('c7-price').value = UI.won(Math.max(0, UI.parse(q.price))); applied = true; }
    if (q.youth != null && q.youth !== '') { if (setCheck('c7-youth', q.youth)) applied = true; }
    if (q.under40 != null && q.under40 !== '') { if (setCheck('c7-under40', q.under40)) applied = true; }
    if (q.eitc != null && q.eitc !== '') { if (setCheck('c7-eitc', q.eitc)) applied = true; }
    if (q.hh === 'single' || q.hh === 'singleEarner' || q.hh === 'dualEarner') { if ($('c7-eitc-household')) { $('c7-eitc-household').value = q.hh; applied = true; } }
    if (q.ev != null && q.ev !== '') { if (setCheck('c7-ev', q.ev)) applied = true; }
    if (q.child != null && q.child !== '') { if (setCheck('c7-child', q.child)) applied = true; }
    syncVisibility();
    return applied;
  }

  /* --- 예시 프리셋: 상단 칩을 누르면 조건만 채우고 계산은 render() → Calc.check2027Calc 에 맡깁니다 --- */
  var PRESETS = {
    'office-rent': { job: 'employee',  income: 40000000, housing: 'rent',  rent: 1000000, price: 500000000, youth: false, under40: true, eitc: false, eitcHousehold: 'singleEarner', ev: false, child: false },
    'minwage':     { job: 'minwage',   income: 40000000, housing: 'rent',  rent: 1000000, price: 500000000, youth: false, under40: true, eitc: false, eitcHousehold: 'singleEarner', ev: false, child: false },
    'freelance':   { job: 'freelance', income: 40000000, housing: 'rent',  rent: 1000000, price: 500000000, youth: false, under40: true, eitc: false, eitcHousehold: 'singleEarner', ev: false, child: false },
    'one-house':   { job: 'employee',  income: 40000000, housing: 'house', rent: 1000000, price: 500000000, youth: false, under40: true, eitc: false, eitcHousehold: 'singleEarner', ev: false, child: false },
    'first-ev':    { job: 'employee',  income: 40000000, housing: 'first', rent: 1000000, price: 500000000, youth: false, under40: true, eitc: false, eitcHousehold: 'singleEarner', ev: true,  child: false },
    'youth-rent':  { job: 'employee',  income: 60000000, housing: 'rent',  rent: 1000000, price: 500000000, youth: true,  under40: true, eitc: false, eitcHousehold: 'singleEarner', ev: false, child: false }
  };
  var PRESET_KEYS = ['office-rent', 'minwage', 'freelance', 'one-house', 'first-ev', 'youth-rent'];

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    setRadio('c7-job', p.job);
    setRadio('c7-housing', p.housing);
    if ($('c7-income')) $('c7-income').value = UI.won(p.income);
    if ($('c7-rent')) $('c7-rent').value = UI.won(p.rent);
    if ($('c7-price')) $('c7-price').value = UI.won(p.price);
    setCheck('c7-youth', p.youth ? '1' : '0');
    setCheck('c7-under40', p.under40 ? '1' : '0');
    setCheck('c7-eitc', p.eitc ? '1' : '0');
    setCheck('c7-ev', p.ev ? '1' : '0');
    setCheck('c7-child', p.child ? '1' : '0');
    if ($('c7-eitc-household')) $('c7-eitc-household').value = p.eitcHousehold;
    render();
  }

  /* 현재 입력이 어느 프리셋과 같은지 — 같으면 그 칩만 aria-pressed="true" */
  function presetOf(input) {
    for (var k = 0; k < PRESET_KEYS.length; k++) {
      var p = PRESETS[PRESET_KEYS[k]];
      if (p.job !== input.job || p.housing !== input.housing) continue;
      if ((p.job === 'employee' || p.job === 'freelance') && p.income !== input.income) continue;
      if (p.housing === 'rent' && p.rent !== input.rent) continue;
      if (p.housing === 'house' && p.price !== input.price) continue;
      if (p.housing === 'first' && p.under40 !== input.under40) continue;
      if (p.youth !== input.youth || p.eitc !== input.eitc || p.ev !== input.ev || p.child !== input.child) continue;
      if (p.eitc && p.eitcHousehold !== input.eitcHousehold) continue;
      return PRESET_KEYS[k];
    }
    return '';
  }

  function syncPresets(input) {
    var active = presetOf(input);
    var btns = document.querySelectorAll('[data-c7-preset]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-c7-preset') === active ? 'true' : 'false');
    }
  }

  function jobText(r) {
    var inc = '';
    if (r.job === 'employee') inc = '연봉 ' + UI.won(r.income) + '원';
    else if (r.job === 'freelance') inc = '연 소득 ' + UI.won(r.income) + '원';
    else if (r.job === 'minwage') inc = '2027 최저시급 10,700원(월 2,236,300원)';
    else inc = '구직·무직';
    var jobLabel = { employee: '직장인', freelance: '프리랜서', minwage: '최저임금', jobseeker: '구직·무직' }[r.job] || '직장인';
    return jobLabel + ' · ' + inc;
  }

  function housingText(r) {
    if (r.housing === 'rent') return '월세 ' + UI.won(r.rent) + '원';
    if (r.housing === 'house') return '1주택 보유 · 공시가격 ' + UI.won(r.price) + '원';
    if (r.housing === 'first') return '생애최초 내 집' + (r.under40 ? ' · 만 40세 미만' : ' · 만 40세 이상');
    return '부모님 집·기타';
  }

  function conditionsText(r) {
    var parts = [jobText(r), housingText(r)];
    if (r.youth) parts.push('청년');
    if (r.ev) parts.push('전기차 구매 예정');
    if (r.eitc) parts.push('근로장려금 대상 가구');
    if (r.child) parts.push('출산·육아 개편 참고');
    return parts.join(' · ');
  }

  function itemCard(it) {
    var color = it.group === 'pending' || !it.amount ? 'var(--muted)' : (it.amount > 0 ? 'var(--good)' : 'var(--warn)');
    var amountText = it.group === 'pending'
      ? (it.amount ? signedWon(it.amount) + ' (합계 제외)' : '합계 제외')
      : (it.amount ? signedWon(it.amount) : '변화 없음');
    var links = (it.links || []).map(function (l) {
      return '<a href="' + UI.escape(l.href) + '">' + UI.escape(l.label) + ' →</a>';
    }).join(' ');
    return '<div class="c7-item' + (it.group === 'pending' ? ' c7-item--pending' : '') + '" style="border-left-color:' + color + '">' +
      '<div class="c7-item__top">' +
        '<strong class="c7-item__title">' + UI.escape(it.title) + '</strong>' +
        '<span class="c7-item__amount" style="color:' + color + '">' + amountText + '</span>' +
      '</div>' +
      '<div><span class="c7-item__badge">' + UI.escape(it.badge || '') + '</span></div>' +
      '<p class="c7-item__detail">' + UI.escape(it.detail) + '</p>' +
      (links ? '<p class="c7-item__links"><span class="c7-item__lead">자세히 계산하기</span>' + links + '</p>' : '') +
    '</div>';
  }

  function setStatClass(id, n) {
    var el = $(id);
    if (!el || !el.classList) return;
    el.classList.remove('stat--good');
    el.classList.remove('stat--warn');
    if (n > 0) el.classList.add('stat--good');
    else if (n < 0) el.classList.add('stat--warn');
  }

  function render() {
    syncVisibility();
    var input = currentInput();
    var r = Calc.check2027Calc(input);
    last = r;
    syncPresets(input);

    /* --- 히어로 --- */
    if ($('out-c7-hero')) $('out-c7-hero').textContent = signedWon(r.total);
    if ($('out-c7-hero-sub')) {
      var gs = r.goodTotal ? '좋아진 것 ' + signedWon(r.goodTotal) : '좋아진 것 없음';
      var bs = r.badTotal ? '부담 늘어난 것 ' + signedWon(r.badTotal) : '부담 늘어난 것 없음';
      $('out-c7-hero-sub').textContent = gs + ' · ' + bs + (r.others.length ? ' · 확인 대기·참고 ' + r.others.length + '건 별도' : '');
    }
    if ($('out-c7-recur')) $('out-c7-recur').textContent = signedWon(r.recurringTotal);
    if ($('out-c7-month')) $('out-c7-month').textContent = signedWon(r.monthly);
    if ($('out-c7-once')) $('out-c7-once').textContent = signedWon(r.onceTotal);
    if ($('out-c7-pending')) $('out-c7-pending').textContent = r.pendingTotal ? signedWon(r.pendingTotal) : (r.others.length ? UI.won(r.others.length) + '건' : '0원');
    setStatClass('c7-stat-recur', r.recurringTotal);
    setStatClass('c7-stat-month', r.monthly);
    setStatClass('c7-stat-once', r.onceTotal);

    var badge = $('out-c7-badge');
    if (badge) {
      var pendingCount = 0;
      for (var pi = 0; pi < r.others.length; pi++) if (r.others[pi].group === 'pending') pendingCount++;
      if (pendingCount > 0) { badge.textContent = '확인 대기 ' + pendingCount + '건 별도'; badge.className = 'badge badge--warn'; }
      else { badge.textContent = '2027-01-01 시행'; badge.className = 'badge badge--isa'; }
    }

    if ($('out-c7-note')) {
      var note = '2027-01-01 시행 기준 · 확정 항목만 합계에 포함(한 번 받는 혜택은 \'2027년 한 번\'으로 구분) · 월 평균은 매년 반복 항목 ÷ 12 · 생애최초·전기차 취득세 감면은 법률 제22178호(지방세특례제한법, 2026-12-31 공포) 반영.';
      if (r.notes && r.notes.length) note += ' ' + r.notes.join(' ');
      $('out-c7-note').textContent = note;
    }

    /* --- 항목 카드 --- */
    function fill(listId, wrapId, countId, arr, word) {
      var box = $(listId);
      if (box) box.innerHTML = arr.map(itemCard).join('');
      if ($(wrapId)) $(wrapId).hidden = arr.length === 0;
      if ($(countId)) $(countId).textContent = arr.length ? word.replace('{n}', UI.won(arr.length)) : '';
    }
    fill('out-c7-goods', 'c7-goods-wrap', 'out-c7-goods-count', r.goods, '{n}개');
    fill('out-c7-bads', 'c7-bads-wrap', 'out-c7-bads-count', r.bads, '{n}개');
    fill('out-c7-others', 'c7-others-wrap', 'out-c7-others-count', r.others, '{n}건 · 합계 제외');
    if ($('out-c7-empty')) $('out-c7-empty').hidden = !(r.goods.length === 0 && r.bads.length === 0 && r.others.length === 0);

    /* --- 복사용 요약 --- */
    var lines = [];
    lines.push('[세후지갑 2027 내 돈 뭐 바뀌지? 1분 진단]');
    lines.push('조건: ' + conditionsText(r));
    lines.push('2027년 순변화: ' + signedWon(r.total) + ' (매년 반복 ' + signedWon(r.recurringTotal) + ' · 월 평균 ' + signedWon(r.monthly) + ' · 2027년 한 번 ' + signedWon(r.onceTotal) + ')');
    for (var i = 0; i < r.goods.length; i++) lines.push('· 좋아진 것 — ' + r.goods[i].title + ': ' + signedWon(r.goods[i].amount));
    for (var j = 0; j < r.bads.length; j++) lines.push('· 부담 늘어난 것 — ' + r.bads[j].title + ': ' + signedWon(r.bads[j].amount));
    for (var k = 0; k < r.others.length; k++) lines.push('· 확인 대기·참고(합계 제외) — ' + r.others[k].title + (r.others[k].amount ? ': ' + signedWon(r.others[k].amount) : ''));
    if (r.notes.length) lines.push('참고: ' + r.notes.join(' '));
    lines.push('2027-01-01 시행 기준 · 법률 제22178호(지방세특례제한법, 2026-12-31 공포) 반영 · 참고용 추정치');
    lastSummary = lines.join('\n');

    /* --- 카드 이미지 --- */
    var rows = [];
    for (var g = 0; g < r.goods.length && rows.length < 3; g++) rows.push({ label: r.goods[g].title, value: signedWon(r.goods[g].amount) });
    for (var b = 0; b < r.bads.length && rows.length < 5; b++) rows.push({ label: r.bads[b].title, value: signedWon(r.bads[b].amount) });
    if (r.pendingTotal) rows.push({ label: '확인 대기·참고 (합계 제외)', value: signedWon(r.pendingTotal) });
    var cardNotes = ['매년 반복 ' + signedWon(r.recurringTotal) + ' · 월 평균 ' + signedWon(r.monthly) + ' · 2027년 한 번 ' + signedWon(r.onceTotal)];
    if (r.others.length) cardNotes.push('확인 대기·참고 ' + r.others.length + '건은 합계에서 제외했습니다.');
    cardNotes.push('2027-01-01 시행 기준 · 법률 제22178호 반영 · 참고용 추정치');
    lastCard = {
      title: '2027 내 돈 뭐 바뀌지?',
      subtitle: conditionsText(r),
      headline: { label: '2027년 순변화 (확정 항목 합계)', value: signedWon(r.total), sub: '좋아진 것 ' + signedWon(r.goodTotal) + ' · 부담 늘어난 것 ' + signedWon(r.badTotal) },
      rows: rows,
      notes: cardNotes,
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('c7-form');
    if (!form) return;

    var numIds = ['c7-income', 'c7-rent', 'c7-price'];
    for (var i = 0; i < numIds.length; i++) {
      if ($(numIds[i])) UI.bindNumberInput($(numIds[i]), render);
    }
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    /* 예시 프리셋 칩 — data-c7-preset 값을 채워 render() */
    var presetBox = form.querySelector('.c7-presets');
    if (presetBox) {
      presetBox.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== presetBox) {
          if (t.getAttribute && t.getAttribute('data-c7-preset')) { applyPreset(t.getAttribute('data-c7-preset')); return; }
          t = t.parentNode;
        }
      });
    }

    if (SHARE) {
      SHARE.init({
        page: 'check-2027.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-check-2027-' + SHARE.stamp() + '.png'; },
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
