/* =========================================================
   부양가족 인적공제 판정 (dependent-credit.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.dependentCreditCalc 로만 합니다.
   - 소득세법 제50조(기본공제 150만)·제51조(추가공제: 경로우대 100만·장애인 200만·부녀자 50만·한부모 100만)
   - 소득세법 제59조의2(자녀세액공제 25/55/95만, 출산·입양 30/50/70만)
   - 2026년 귀속: 소득금액 100만·총급여 500만 이하, 출산·입양 세액공제 유지
   - 2027년 귀속(법률 제22151호, 2026.12.22. 공포): 소득금액 300만·총급여 750만 이하,
     출산·입양 세액공제(제59조의2 제3항) 폐지
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { return UI.parse($(id) ? $(id).value : ''); }
  function raw(id) { return $(id) ? String($(id).value == null ? '' : $(id).value).trim() : ''; }
  function isChecked(id) { var el = $(id); return !!(el && el.checked); }

  var SHARE = (typeof MoneyShare !== 'undefined') ? MoneyShare : null;
  var last = null;
  var lastSummary = '';
  var lastCard = null;
  var MEMBERS = [1, 2, 3, 4];
  var RELS = ['none', 'spouse', 'parent', 'child', 'sibling', 'other'];
  var TYPES = ['none', 'work', 'other'];

  function mEl(k, suffix) { var id = 'dc-m' + k + '-' + suffix; return document.getElementById(id); }

  function memberInput(k) {
    var relEl = mEl(k, 'rel');
    var typeEl = mEl(k, 'type');
    var liveEl = mEl(k, 'live');
    var birthEl = mEl(k, 'birth');
    var incomeEl = mEl(k, 'income');
    return {
      rel: relEl ? String(relEl.value) : 'none',
      birth: UI.parse(birthEl ? birthEl.value : ''),
      incomeType: typeEl ? String(typeEl.value) : 'none',
      income: UI.parse(incomeEl ? incomeEl.value : ''),
      live: liveEl ? String(liveEl.value) !== 'n' : true,
      disabled: isChecked('dc-m' + k + '-dis'),
      dup: isChecked('dc-m' + k + '-dup')
    };
  }

  function currentInput() {
    var members = [];
    for (var i = 0; i < MEMBERS.length; i++) members.push(memberInput(MEMBERS[i]));
    var bc = 'none';
    if (isChecked('dc-bc-first')) bc = 'first';
    else if (isChecked('dc-bc-second')) bc = 'second';
    else if (isChecked('dc-bc-third')) bc = 'third';
    return {
      year: isChecked('dc-year-2027') ? '2027' : '2026',
      female: !isChecked('dc-female-n'),
      spouse: !isChecked('dc-spouse-n'),
      head: !isChecked('dc-head-n'),
      gross: val('dc-gross'),
      birthCredit: bc,
      members: members
    };
  }

  function contextParams() {
    var inp = currentInput();
    var p = {
      year: inp.year,
      female: inp.female ? '1' : '0',
      spouse: inp.spouse ? '1' : '0',
      head: inp.head ? '1' : '0',
      gross: String(Math.round(inp.gross)),
      bc: inp.birthCredit
    };
    for (var i = 0; i < inp.members.length; i++) {
      var k = i + 1, m = inp.members[i];
      p['rel' + k] = m.rel;
      p['birth' + k] = String(Math.round(m.birth));
      p['type' + k] = m.incomeType;
      p['inc' + k] = String(Math.round(m.income));
      p['live' + k] = m.live ? '1' : '0';
      p['dis' + k] = m.disabled ? '1' : '0';
      p['dup' + k] = m.dup ? '1' : '0';
    }
    return p;
  }

  function setRadio(yesId, noId, on) {
    if ($(yesId)) $(yesId).checked = !!on;
    if ($(noId)) $(noId).checked = !on;
  }

  function applyParams(q) {
    var applied = false;
    if (q.year === '2026' || q.year === '2027') {
      if ($('dc-year-2026')) $('dc-year-2026').checked = (q.year === '2026');
      if ($('dc-year-2027')) $('dc-year-2027').checked = (q.year === '2027');
      applied = true;
    }
    if (q.female === '1' || q.female === '0') { setRadio('dc-female-y', 'dc-female-n', q.female === '1'); applied = true; }
    if (q.spouse === '1' || q.spouse === '0') { setRadio('dc-spouse-y', 'dc-spouse-n', q.spouse === '1'); applied = true; }
    if (q.head === '1' || q.head === '0') { setRadio('dc-head-y', 'dc-head-n', q.head === '1'); applied = true; }
    if (q.gross != null && q.gross !== '') {
      var g = UI.parse(q.gross);
      if (isFinite(g) && g >= 0 && $('dc-gross')) { $('dc-gross').value = UI.won(g); applied = true; }
    }
    if (q.bc && ['none', 'first', 'second', 'third'].indexOf(String(q.bc)) >= 0) {
      var bc = String(q.bc);
      if ($('dc-bc-none')) $('dc-bc-none').checked = bc === 'none';
      if ($('dc-bc-first')) $('dc-bc-first').checked = bc === 'first';
      if ($('dc-bc-second')) $('dc-bc-second').checked = bc === 'second';
      if ($('dc-bc-third')) $('dc-bc-third').checked = bc === 'third';
      applied = true;
    }
    for (var i = 0; i < MEMBERS.length; i++) {
      var k = MEMBERS[i];
      if (q['rel' + k] != null && RELS.indexOf(String(q['rel' + k])) >= 0 && mEl(k, 'rel')) {
        mEl(k, 'rel').value = String(q['rel' + k]); applied = true;
      }
      if (q['birth' + k] != null && q['birth' + k] !== '') {
        var b = UI.parse(q['birth' + k]);
        if (isFinite(b) && b >= 1900 && b <= 2030 && mEl(k, 'birth')) { mEl(k, 'birth').value = String(Math.round(b)); applied = true; }
      }
      if (q['type' + k] != null && TYPES.indexOf(String(q['type' + k])) >= 0 && mEl(k, 'type')) {
        mEl(k, 'type').value = String(q['type' + k]); applied = true;
      }
      if (q['inc' + k] != null && q['inc' + k] !== '') {
        var inc = UI.parse(q['inc' + k]);
        if (isFinite(inc) && inc >= 0 && mEl(k, 'income')) { mEl(k, 'income').value = UI.won(inc); applied = true; }
      }
      if (q['live' + k] === '1' || q['live' + k] === '0') { if (mEl(k, 'live')) mEl(k, 'live').value = q['live' + k] === '1' ? 'y' : 'n'; applied = true; }
      if (q['dis' + k] === '1' || q['dis' + k] === '0') { if (mEl(k, 'dis')) mEl(k, 'dis').checked = q['dis' + k] === '1'; applied = true; }
      if (q['dup' + k] === '1' || q['dup' + k] === '0') { if (mEl(k, 'dup')) mEl(k, 'dup').checked = q['dup' + k] === '1'; applied = true; }
    }
    return applied;
  }

  function wonText(n) { return UI.won(n) + '원'; }
  function manText(n) { return UI.won(n) + '원'; }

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
      if (r && r.valid) el.classList.add(r.capped ? 'badge--warn' : 'badge--safe');
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function memberRows(r) {
    var out = [];
    for (var i = 0; i < r.members.length; i++) {
      var m = r.members[i];
      var who = m.relLabel + (m.birth > 0 ? ' · ' + m.birth + '년생' : '');
      var status = m.eligible ? '대상' : '제외';
      var baseTxt = m.eligible ? wonText(m.base) : '—';
      var extra = m.senior + m.disabled;
      var extraTxt = extra > 0 ? wonText(extra) : '—';
      var why = [];
      if (!m.eligible) why = why.concat(m.reasons);
      else if (extra > 0) {
        if (m.senior > 0) why.push('경로우대 100만 원');
        if (m.disabled > 0) why.push('장애인 200만 원');
      }
      if (m.childCreditEligible) why.push('자녀세액공제 대상');
      why = why.concat(m.notes);
      out.push('<tr' + (m.eligible ? '' : ' class="is-muted"') + '><td>' + UI.escape(who) + '</td><td>' + status + '</td><td>' +
        UI.escape(baseTxt) + '</td><td>' + UI.escape(extraTxt) + '</td><td>' + UI.escape(why.join(' · ') || '—') + '</td></tr>');
    }
    if (!out.length) out.push('<tr><td colspan="5">부양가족 관계를 선택하면 판정 결과가 여기에 표시됩니다.</td></tr>');
    return out.join('');
  }

  function bracketRows(r) {
    var out = [];
    for (var i = 0; i < r.brackets.length; i++) {
      var b = r.brackets[i];
      out.push('<tr><td>' + b.ratePct + '% 구간</td><td>' + wonText(b.income) + '</td><td>' + wonText(b.local) + '</td><td class="is-highlight">' + wonText(b.total) + '</td></tr>');
    }
    return out.join('');
  }

  function render() {
    var r = Calc.dependentCreditCalc(currentInput());
    last = r;
    setBadge('out-dc-verdict', r);
    UI.text('out-dc-hero', wonText(r.personalTotal));
    UI.text('out-dc-hero-sub', r.yearLabel + ' · 인적공제 대상 ' + r.friendCount + '명(본인 포함) · 근로소득금액 ' + wonText(r.compIncome));
    UI.text('out-dc-self', wonText(r.selfBase));
    UI.text('out-dc-basic', wonText(r.basicMemberTotal));
    UI.text('out-dc-extra', wonText(r.seniorTotal + r.disabledTotal));
    UI.text('out-dc-own', wonText(r.ownAdditional) + (r.ownAdditional > 0 ? ' (' + r.additionalLabel + ')' : ''));
    UI.text('out-dc-personal', wonText(r.personalTotal));
    UI.text('out-dc-comp', wonText(r.compIncome));
    UI.text('out-dc-child', wonText(r.childCredit) + (r.childCreditCount > 0 ? ' (' + r.childCreditCount + '명)' : ''));
    UI.text('out-dc-birth', r.birthCreditAllowed ? wonText(r.birthCredit) : '0원 (2027년 귀속부터 폐지)');
    UI.text('out-dc-taxcredit', wonText(r.taxCreditTotal));
    UI.html('dc-member-body', memberRows(r));
    UI.html('dc-bracket-body', bracketRows(r));
    var criteria = r.yearLabel + ' 기준: 배우자·부양가족 소득금액 ' + wonText(r.incomeLimit) + ' 이하(근로소득만 있으면 총급여 ' +
      wonText(r.salaryLimit) + ' 이하), 직계존속 ' + r.parentBirthMax + '.12.31 이전 출생(60세 이상), 직계비속 ' + r.childBirthMin +
      '.1.1 이후 출생(20세 이하), 경로우대 ' + r.seniorBirthMax + '.12.31 이전 출생(70세 이상).';
    UI.text('dc-year-note', criteria);
    UI.text('dc-note', criteria + ' 인적공제 합계는 종합소득금액(' + wonText(r.compIncome) + ') 한도로 적용됩니다.');
    listWarnings('dc-warning', r.warnings);
    if ($('dc-bc-wrap')) $('dc-bc-wrap').hidden = !r.birthCreditAllowed;
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r) { lastSummary = ''; lastCard = null; return; }
    var cond = r.yearLabel + ' · ' + (r.female ? '여성' : '남성') + ' · 배우자 ' + (r.hasSpouse ? '있음' : '없음') +
      ' · 총급여 ' + wonText(r.gross) + ' · 인적공제 대상 ' + r.friendCount + '명';
    lastSummary =
      '[세후지갑 부양가족 인적공제 판정]\n' +
      '조건: ' + cond + '\n' +
      '· 본인 기본공제: ' + wonText(r.selfBase) + '\n' +
      '· 부양가족 기본공제: ' + wonText(r.basicMemberTotal) + '\n' +
      '· 경로우대·장애인 추가공제: ' + wonText(r.seniorTotal + r.disabledTotal) + '\n' +
      '· 부녀자·한부모 추가공제: ' + wonText(r.ownAdditional) + (r.ownAdditional > 0 ? ' (' + r.additionalLabel + ')' : '') + '\n' +
      '· 인적공제 합계: ' + wonText(r.personalTotal) + '\n' +
      '· 자녀세액공제: ' + wonText(r.childCredit) + ' (' + r.childCreditCount + '명)\n' +
      '· 출산·입양 세액공제: ' + wonText(r.birthCredit) + '\n' +
      '· 세액공제 합계: ' + wonText(r.taxCreditTotal);
    lastCard = {
      title: '부양가족 인적공제 판정',
      subtitle: cond,
      headline: { label: '인적공제 합계 (소득공제)', value: wonText(r.personalTotal),
        sub: '본인 ' + wonText(r.selfBase) + ' + 부양가족 기본 ' + wonText(r.basicMemberTotal) + ' + 추가 ' + wonText(r.seniorTotal + r.disabledTotal + r.ownAdditional) },
      rows: [
        { label: '인적공제 대상', value: r.friendCount + '명 (본인 포함)' },
        { label: '부양가족 기본공제', value: wonText(r.basicMemberTotal) },
        { label: '경로우대·장애인 추가공제', value: wonText(r.seniorTotal + r.disabledTotal) },
        { label: '부녀자·한부모 추가공제', value: wonText(r.ownAdditional) },
        { label: '자녀세액공제', value: wonText(r.childCredit) },
        { label: '출산·입양 세액공제', value: wonText(r.birthCredit) }
      ],
      notes: [
        r.yearLabel + ' 소득세법 제50조·제51조·제59조의2 기준. 부양가족 소득금액 ' + wonText(r.incomeLimit) + '(근로소득만 있으면 총급여 ' + wonText(r.salaryLimit) + ') 이하, 판정 시점은 12월 31일 현재입니다.',
        '세율 구간별 절세액과 중복 공제 가능성은 실제 소득·가족 상황에 따라 달라지는 참고용 추정치입니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('dc-form');
    if (!form) return;

    if ($('dc-gross')) UI.bindNumberInput($('dc-gross'), render);
    for (var i = 0; i < MEMBERS.length; i++) {
      var k = MEMBERS[i];
      if (mEl(k, 'income')) UI.bindNumberInput(mEl(k, 'income'), render);
      if (mEl(k, 'birth')) {
        (function (el) {
          el.addEventListener('input', function () {
            var digits = String(el.value || '').replace(/[^0-9]/g, '').slice(0, 4);
            if (el.value !== digits) el.value = digits;
            render();
          });
        })(mEl(k, 'birth'));
      }
    }
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['dc-year-2026', 'dc-year-2027', 'dc-female-y', 'dc-female-n', 'dc-spouse-y', 'dc-spouse-n',
      'dc-head-y', 'dc-head-n', 'dc-bc-none', 'dc-bc-first', 'dc-bc-second', 'dc-bc-third'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });
    for (var j = 0; j < MEMBERS.length; j++) {
      'rel type live'.split(' ').forEach(function (suffix) {
        var el = mEl(MEMBERS[j], suffix);
        if (el) el.addEventListener('change', render);
      });
    }

    if (SHARE) {
      SHARE.init({
        page: 'dependent-credit.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-dependent-credit-' + SHARE.stamp() + '.png'; },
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
