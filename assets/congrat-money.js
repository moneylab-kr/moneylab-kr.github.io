/* =========================================================
   축의금 · 부의금(경조사비) 적정액 (congrat-money.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.congratMoneyCalc 하나로만 합니다.
   관계 기본액(참석+식사) → 식대·불참 조정 → 연령·상황 배수
   → 받은 이력(받은 금액 이상) → 관용 금액·홀수 금액 래더로 올림.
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

  var EVENT_RADIOS = ['cm-event-wedding', 'cm-event-funeral'];
  var REL_RADIOS = ['cm-rel-family', 'cm-rel-best', 'cm-rel-colleague', 'cm-rel-acq', 'cm-rel-business'];
  var REL_IDS = { family: 'cm-rel-family', best: 'cm-rel-best', colleague: 'cm-rel-colleague', acquaintance: 'cm-rel-acq', business: 'cm-rel-business' };
  var STATUS_RADIOS = ['cm-status-student', 'cm-status-junior', 'cm-status-general', 'cm-status-senior'];

  /* ---------- 입력 읽기 ---------- */
  function currentEvent() { return isChecked('cm-event-funeral') ? 'funeral' : 'wedding'; }

  function currentRelation() {
    if (isChecked('cm-rel-family')) return 'family';
    if (isChecked('cm-rel-best')) return 'best';
    if (isChecked('cm-rel-acq')) return 'acquaintance';
    if (isChecked('cm-rel-business')) return 'business';
    return 'colleague';
  }

  function currentStatus() {
    if (isChecked('cm-status-student')) return 'student';
    if (isChecked('cm-status-junior')) return 'junior';
    if (isChecked('cm-status-senior')) return 'senior';
    return 'general';
  }

  function readInput() {
    return {
      event: currentEvent(),
      relation: currentRelation(),
      attend: isChecked('cm-attend-yes'),
      meal: isChecked('cm-meal-yes'),
      status: currentStatus(),
      received: val('cm-received'),
      odd: isChecked('cm-odd')
    };
  }

  function contextParams() {
    return {
      event: currentEvent(),
      rel: currentRelation(),
      attend: isChecked('cm-attend-yes') ? '1' : '0',
      meal: isChecked('cm-meal-yes') ? '1' : '0',
      status: currentStatus(),
      recv: String(val('cm-received')),
      odd: isChecked('cm-odd') ? '1' : '0'
    };
  }

  function checkOnly(ids, id) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.checked = (ids[i] === id);
    }
  }

  function boolParam(v) { return String(v) === '1' || String(v) === 'true'; }

  function applyParams(q) {
    var applied = false;
    if (q.event === 'wedding' || q.event === 'funeral') {
      checkOnly(EVENT_RADIOS, q.event === 'funeral' ? 'cm-event-funeral' : 'cm-event-wedding');
      applied = true;
    }
    if (q.rel != null && REL_IDS[String(q.rel)]) {
      checkOnly(REL_RADIOS, REL_IDS[String(q.rel)]);
      applied = true;
    }
    if (q.attend != null) {
      checkOnly(['cm-attend-yes', 'cm-attend-no'], boolParam(q.attend) ? 'cm-attend-yes' : 'cm-attend-no');
      applied = true;
    }
    if (q.meal != null) {
      checkOnly(['cm-meal-yes', 'cm-meal-no'], boolParam(q.meal) ? 'cm-meal-yes' : 'cm-meal-no');
      applied = true;
    }
    if (q.status != null && ['student', 'junior', 'general', 'senior'].indexOf(String(q.status)) >= 0) {
      checkOnly(STATUS_RADIOS, 'cm-status-' + String(q.status));
      applied = true;
    }
    if (q.recv != null && q.recv !== '') {
      var v = UI.parse(q.recv);
      if (isFinite(v) && v >= 0 && v <= 1000000000 && $('cm-received')) {
        $('cm-received').value = UI.won(v);
        applied = true;
      }
    }
    if (q.odd != null && $('cm-odd')) {
      $('cm-odd').checked = boolParam(q.odd);
      applied = true;
    }
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) out.amount = String(last.recommended);
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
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

  function setVerdictBadge(r) {
    var el = $('out-cm-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      el.classList.add('badge--safe');
    }
    el.textContent = r.valid ? r.verdictLabel : '—';
  }

  function attendMealLabel(r) {
    if (!r.attend) return '불참';
    return r.meal ? '참석 · 식사 포함' : '참석 · 식사 안 함';
  }

  function buildNote(r) {
    var parts = [];
    parts.push(r.eventTitle + ', ' + r.relationLabel + ', ' + attendMealLabel(r) + ', ' + r.statusLabel +
      ' 기준으로 ' + wonText(r.recommended) + '을 권합니다(범위 ' + wonText(r.minAmount) + '~' + wonText(r.maxAmount) + ').');
    if (r.raisedByHistory) {
      parts.push('내가 받은 금액 ' + wonText(r.received) + ' 이상으로 맞췄습니다.');
    }
    parts.push('봉투 앞면에는 "' + r.envelope + '"' + (r.event === 'funeral' ? ' 또는 "삼가 고인의 명복을 빕니다"' : '') +
      ', 뒷면 왼쪽 아래에는 소속과 이름을 적으세요.');
    return parts.join(' ');
  }

  /* ---------- 표 ---------- */
  function calcBodyHtml(r) {
    function row(label, value, detail, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + UI.escape(label) + '</td><td>' + UI.escape(value) + '</td><td>' + UI.escape(detail) + '</td></tr>';
    }
    var ev = Calc.CONGRAT.events[r.event];
    var out = [];
    out.push(row('경조사', r.eventTitle, r.event === 'wedding' ? '결혼식 축의금' : '장례식 부의금'));
    out.push(row('나와의 관계', r.relationLabel, '기본액(참석+식사·직장인 기준) ' + wonText(r.relationBase)));
    out.push(row('참석 · 식사', attendMealLabel(r), r.attend ? (r.meal ? '식사 포함' : '식대 ' + wonText(ev.mealCut) + ' 차감') : '기본액 × ' + Math.round(ev.absentRate * 100) + '%'));
    out.push(row('식대·불참 조정 후', wonText(r.afterMeal), r.attend ? (r.meal ? '기본액 그대로' : wonText(r.relationBase) + ' − ' + wonText(ev.mealCut)) : wonText(r.relationBase) + ' × ' + Math.round(ev.absentRate * 100) + '%'));
    out.push(row('연령·상황 배수', r.statusLabel + ' × ' + r.statusMult, '조정 후 ' + wonText(r.afterMeal) + ' × ' + r.statusMult + ' = ' + wonText(r.afterStatus)));
    out.push(row('받은 이력', r.received > 0 ? wonText(r.received) : '없음', r.received > 0 ? (r.raisedByHistory ? '받은 금액 이상으로 올림' : '적정액 이하 · 변경 없음') : '입력하지 않음'));
    out.push(row('금액 정리', r.odd ? '홀수 관행' : '관용 금액', '3·5·7·10·15·20·30·50·100만 원' + (r.odd ? ' → 홀수 금액 래더' : '')));
    out.push(row('권장 금액', wonText(r.recommended), r.historyApplied ? '받은 금액 이상 반영' : '조정 후 금액 이상으로 올림', 'is-highlight'));
    out.push(row('범위 (한 단계 아래 ~ 위)', wonText(r.minAmount) + ' ~ ' + wonText(r.maxAmount), '형편·친분에 따라 선택'));
    return out.join('');
  }

  function relationBodyHtml(r) {
    var list = Calc.CONGRAT.relations[r.event];
    var ev = Calc.CONGRAT.events[r.event];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var attendMeal = b.base;
      var attendNoMeal = Math.max(Calc.CONGRAT.minAmount, b.base - ev.mealCut);
      var absent = Math.round(b.base * ev.absentRate);
      var cur = b.key === r.relation;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + UI.escape(b.label) + (cur ? ' (입력)' : '') + '</td><td>' +
        wonText(attendMeal) + '</td><td>' + wonText(attendNoMeal) + '</td><td>' + wonText(absent) + '</td><td>' + UI.escape(b.note) + '</td></tr>');
    }
    return out.join('');
  }

  function receivedBodyHtml(r) {
    var list = Calc.CONGRAT.receivedLadder;
    var ladder = r.ladder;
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      var minReply = 0;
      for (var j = 0; j < ladder.length; j++) {
        if (ladder[j] >= v) { minReply = ladder[j]; break; }
      }
      if (!minReply) minReply = Math.ceil(v / 100000) * 100000;
      var nextReply = minReply;
      for (var k = 0; k < ladder.length; k++) {
        if (ladder[k] > minReply) { nextReply = ladder[k]; break; }
      }
      var cur = r.received > 0 && Math.abs(r.received - v) < 1;
      out.push('<tr' + (cur ? ' class="is-highlight"' : '') + '><td>' + wonText(v) + (cur ? ' (입력)' : '') + '</td><td>' +
        wonText(minReply) + '</td><td>' + wonText(nextReply) + '</td></tr>');
    }
    return out.join('');
  }

  function clearOutputs() {
    ['out-cm-hero', 'out-cm-hero-sub', 'out-cm-min', 'out-cm-max', 'out-cm-base', 'out-cm-status',
      'out-cm-history', 'out-cm-envelope', 'out-cm-event'].forEach(function (id) { UI.text(id, '—'); });
    UI.html('cm-calc-body', '');
    UI.html('cm-relation-body', '');
    UI.html('cm-received-body', '');
  }

  function render() {
    var input = readInput();
    var r = Calc.congratMoneyCalc(input);
    last = r;
    setVerdictBadge(r);

    UI.text('out-cm-hero-label', r.eventLabel + ' 적정액');
    UI.text('out-cm-hero', wonText(r.recommended));
    UI.text('out-cm-hero-sub', r.relationLabel + ' · ' + attendMealLabel(r) + ' · ' + r.statusLabel +
      (r.odd ? ' · 홀수 관행' : '') + ' · 범위 ' + wonText(r.minAmount) + '~' + wonText(r.maxAmount));
    UI.text('out-cm-min', wonText(r.minAmount));
    UI.text('out-cm-max', wonText(r.maxAmount));
    UI.text('out-cm-base', wonText(r.relationBase));
    UI.text('out-cm-status', r.statusLabel + ' (' + Math.round(r.statusMult * 100) + '%)');
    UI.text('out-cm-history', r.received > 0 ? wonText(r.received) : '없음');
    UI.text('out-cm-envelope', r.envelope);
    UI.text('out-cm-event', r.eventTitle);

    UI.html('cm-calc-body', calcBodyHtml(r));
    UI.html('cm-relation-body', relationBodyHtml(r));
    UI.html('cm-received-body', receivedBodyHtml(r));
    UI.text('cm-note', buildNote(r));
    listWarnings('cm-warning', r.warnings);

    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = r.eventTitle + ' · ' + r.relationLabel + ' · ' + attendMealLabel(r) + ' · ' + r.statusLabel +
      (r.odd ? ' · 홀수 관행' : '');
    lastSummary =
      '[세후지갑 축의금·부의금 적정액]\n' +
      '조건: ' + cond + '\n' +
      '· 권장 금액: ' + wonText(r.recommended) + ' (' + r.verdictLabel + ')\n' +
      '· 범위: ' + wonText(r.minAmount) + ' ~ ' + wonText(r.maxAmount) + '\n' +
      '· 받은 금액: ' + (r.received > 0 ? wonText(r.received) : '없음') + (r.raisedByHistory ? ' (이상으로 반영)' : '') + '\n' +
      '· 봉투 문구: ' + r.envelope + '\n' +
      '· 봉투 쓰는 법: ' + r.tip;

    lastCard = {
      title: r.eventLabel + ' 적정액 · 경조사비',
      subtitle: cond,
      headline: {
        label: r.eventLabel + ' 적정액',
        value: wonText(r.recommended),
        sub: '범위 ' + wonText(r.minAmount) + ' ~ ' + wonText(r.maxAmount)
      },
      rows: [
        { label: '관계 기본액', value: wonText(r.relationBase) },
        { label: '식대·불참 조정 후', value: wonText(r.afterMeal) },
        { label: '연령·상황 배수', value: r.statusLabel + ' × ' + r.statusMult },
        { label: '받은 금액', value: r.received > 0 ? wonText(r.received) : '없음' },
        { label: '봉투 문구', value: r.envelope },
        { label: '최소 ~ 최대', value: wonText(r.minAmount) + ' ~ ' + wonText(r.maxAmount) }
      ],
      notes: [
        '관계 기본액(참석+식사): 가족·친척 30만 · 절친 20만 · 직장동료 15만(부의금 10만) · 지인 10만 · 거래처 20만 원.',
        '식사 안 함 -5만(부의금 -3만) · 불참 60%(부의금 50%) · 학생 50% · 사회초년생 70% · 여유 125%.',
        '청탁금지법(직무 관련 공직자 등): 축의금·조의금 5만 원, 화환·조화 10만 원.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('cm-form');
    if (!form) return;

    UI.bindNumberInput($('cm-received'), render);
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    EVENT_RADIOS.concat(REL_RADIOS, ['cm-attend-yes', 'cm-attend-no', 'cm-meal-yes', 'cm-meal-no'],
      STATUS_RADIOS, ['cm-odd']).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'congrat-money.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-congrat-money-' + SHARE.stamp() + '.png'; },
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
