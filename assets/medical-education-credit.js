/* =========================================================
   연말정산 의료비·교육비 세액공제 (medical-education-credit.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.medicalEducationCreditCalc 로만 합니다.
   - 소득세법 제59조의4 제2항(의료비)·제3항(교육비), 시행령 제118조의5·제118조의6
   - 의료비: 총급여 3% 초과분. 일반 15%(연 700만 한도), 본인·6세 이하·65세 이상·장애인·중증 15%(한도 없음),
     미숙아·선천성이상아 20%, 난임시술비 30%. 안경·콘택트렌즈 1명당 50만, 산후조리원 출산 1회당 200만(일반 합산).
   - 교육비: 15%. 본인 한도 없음, 취학전·초중고 1명당 300만, 대학생 1명당 900만, 장애인 특수교육비 한도 없음.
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

  function currentYear() { return isChecked('me-year-2027') ? '2027' : '2026'; }

  function currentInput() {
    return {
      year: currentYear(),
      salary: val('me-salary'),
      medicalGeneral: val('me-general'),
      medicalSelf: val('me-self'),
      premature: val('me-premature'),
      infertility: val('me-infertility'),
      glasses: val('me-glasses'),
      glassesPeople: val('me-glasses-n') || 1,
      postpartum: val('me-postpartum'),
      births: val('me-births') || 1,
      reimbursed: val('me-reimbursed'),
      eduSelf: val('me-edu-self'),
      eduMinor: val('me-edu-minor'),
      eduMinorCount: val('me-edu-minor-n') || 1,
      eduCollege: val('me-edu-college'),
      eduCollegeCount: val('me-edu-college-n') || 1,
      eduSpecial: val('me-edu-special')
    };
  }

  function contextParams() {
    var i = currentInput();
    return {
      year: i.year,
      salary: String(Math.round(i.salary)),
      general: String(Math.round(i.medicalGeneral)),
      selfMed: String(Math.round(i.medicalSelf)),
      premature: String(Math.round(i.premature)),
      infertility: String(Math.round(i.infertility)),
      glasses: String(Math.round(i.glasses)),
      glassesN: String(Math.round(i.glassesPeople)),
      postpartum: String(Math.round(i.postpartum)),
      births: String(Math.round(i.births)),
      reimbursed: String(Math.round(i.reimbursed)),
      eduSelf: String(Math.round(i.eduSelf)),
      eduMinor: String(Math.round(i.eduMinor)),
      eduMinorN: String(Math.round(i.eduMinorCount)),
      eduCollege: String(Math.round(i.eduCollege)),
      eduCollegeN: String(Math.round(i.eduCollegeCount)),
      eduSpecial: String(Math.round(i.eduSpecial))
    };
  }

  var MONEY_FIELDS = [
    ['salary', 'me-salary'], ['general', 'me-general'], ['selfMed', 'me-self'], ['premature', 'me-premature'],
    ['infertility', 'me-infertility'], ['glasses', 'me-glasses'], ['postpartum', 'me-postpartum'],
    ['reimbursed', 'me-reimbursed'], ['eduSelf', 'me-edu-self'], ['eduMinor', 'me-edu-minor'],
    ['eduCollege', 'me-edu-college'], ['eduSpecial', 'me-edu-special']
  ];
  var COUNT_FIELDS = [['glassesN', 'me-glasses-n'], ['births', 'me-births'], ['eduMinorN', 'me-edu-minor-n'], ['eduCollegeN', 'me-edu-college-n']];

  function applyParams(q) {
    var applied = false;
    if (q.year === '2026' || q.year === '2027') {
      if ($('me-year-2026')) $('me-year-2026').checked = (q.year === '2026');
      if ($('me-year-2027')) $('me-year-2027').checked = (q.year === '2027');
      applied = true;
    }
    for (var i = 0; i < MONEY_FIELDS.length; i++) {
      var key = MONEY_FIELDS[i][0], id = MONEY_FIELDS[i][1];
      if (q[key] == null || q[key] === '') continue;
      var n = UI.parse(q[key]);
      if (isFinite(n) && n >= 0 && $(id)) { $(id).value = UI.won(n); applied = true; }
    }
    for (var j = 0; j < COUNT_FIELDS.length; j++) {
      var ck = COUNT_FIELDS[j][0], cid = COUNT_FIELDS[j][1];
      if (q[ck] == null || q[ck] === '') continue;
      var c = Math.floor(UI.parse(q[ck]));
      if (isFinite(c) && c >= 0 && $(cid)) { $(cid).value = String(c); applied = true; }
    }
    return applied;
  }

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

  function setBadge(id, r) {
    var el = $(id);
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      if (r) el.classList.add(r.verdictKey === 'safe' ? 'badge--safe' : 'badge--warn');
    }
    el.textContent = r ? r.verdictLabel : '—';
  }

  function medRows(m) {
    var out = [];
    out.push('<tr><td>일반 부양가족 (안경·산후조리원 포함)</td><td>' + wonText(m.generalPool) + '</td><td>' + wonText(m.generalTaxable) + '</td><td>' + MED_RATE + '%</td><td class="is-highlight">' + wonText(m.creditGeneral) + '</td></tr>');
    out.push('<tr><td>본인·6세 이하·65세 이상·장애인·중증</td><td>' + wonText(m.self) + '</td><td>' + wonText(m.selfAfter) + '</td><td>' + MED_RATE + '%</td><td>' + wonText(m.creditSelf) + '</td></tr>');
    out.push('<tr><td>미숙아·선천성이상아</td><td>' + wonText(m.premature) + '</td><td>' + wonText(m.prematureAfter) + '</td><td>20%</td><td>' + wonText(m.creditPremature) + '</td></tr>');
    out.push('<tr><td>난임시술비</td><td>' + wonText(m.infertility) + '</td><td>' + wonText(m.infertilityAfter) + '</td><td>30%</td><td>' + wonText(m.creditInfertility) + '</td></tr>');
    out.push('<tr class="is-highlight"><td>의료비 세액공제 합계</td><td>—</td><td>' + wonText(m.totalTaxable) + '</td><td>—</td><td>' + wonText(m.credit) + '</td></tr>');
    return out.join('');
  }
  var MED_RATE = 15;

  function eduRows(e) {
    var out = [];
    out.push('<tr><td>본인 (대학·대학원·직업훈련·학자금대출 상환)</td><td>' + wonText(e.self) + '</td><td>한도 없음</td><td>' + wonText(e.self) + '</td><td class="is-highlight">' + wonText(Math.round(e.self * 15 / 100)) + '</td></tr>');
    out.push('<tr><td>취학 전·초·중·고 자녀 (' + e.minorCount + '명)</td><td>' + wonText(e.minor) + '</td><td>' + wonText(e.minorCap) + '</td><td>' + wonText(e.minorUsed) + '</td><td>' + wonText(Math.round(e.minorUsed * 15 / 100)) + '</td></tr>');
    out.push('<tr><td>대학생 자녀 (' + e.collegeCount + '명)</td><td>' + wonText(e.college) + '</td><td>' + wonText(e.collegeCap) + '</td><td>' + wonText(e.collegeUsed) + '</td><td>' + wonText(Math.round(e.collegeUsed * 15 / 100)) + '</td></tr>');
    out.push('<tr><td>장애인 특수교육비 (직계존속 포함)</td><td>' + wonText(e.special) + '</td><td>한도 없음</td><td>' + wonText(e.special) + '</td><td>' + wonText(Math.round(e.special * 15 / 100)) + '</td></tr>');
    out.push('<tr class="is-highlight"><td>교육비 세액공제 합계</td><td>—</td><td>—</td><td>' + wonText(e.taxable) + '</td><td>' + wonText(e.credit) + '</td></tr>');
    return out.join('');
  }

  function render() {
    var r = Calc.medicalEducationCreditCalc(currentInput());
    last = r;
    setBadge('out-me-verdict', r);
    var m = r.medical, e = r.education;
    UI.text('out-me-hero', wonText(r.total));
    UI.text('out-me-hero-sub', r.yearLabel + ' · 총급여 ' + wonText(r.salary) + ' → 의료비 ' + wonText(m.credit) + ' + 교육비 ' + wonText(e.credit));
    UI.text('out-me-medical', wonText(m.credit));
    UI.text('out-me-education', wonText(e.credit));
    UI.text('out-me-threshold', wonText(m.threshold));
    UI.text('out-me-med-taxable', wonText(m.totalTaxable));
    UI.text('out-me-ed-taxable', wonText(e.taxable));
    UI.text('out-me-gen-credit', wonText(m.creditGeneral));
    UI.text('out-me-special-credit', wonText(m.creditSelf + m.creditPremature + m.creditInfertility));
    UI.text('out-me-child-credit', wonText(Math.round((e.minorUsed + e.collegeUsed) * 15 / 100)));
    UI.html('me-med-body', medRows(m));
    UI.html('me-ed-body', eduRows(e));
    listWarnings('me-warning', r.warnings);
    UI.text('me-note', r.yearLabel + ' 기준 · 의료비는 총급여 3% 초과분부터 · 세액공제는 종합소득산출세액 한도 내에서만 적용 · 근거: 소득세법 제59조의4 제2·3항, 시행령 제118조의5·제118조의6.');
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var m = r.medical, e = r.education;
    var cond = r.yearLabel + ' · 총급여 ' + wonText(r.salary);
    lastSummary =
      '[세후지갑 연말정산 의료비·교육비 세액공제]\n' +
      '조건: ' + cond + '\n' +
      '· 의료비 세액공제: ' + wonText(m.credit) + ' (3% 문턱 ' + wonText(m.threshold) + ', 공제대상 ' + wonText(m.totalTaxable) + ')\n' +
      '  일반 ' + wonText(m.creditGeneral) + ' · 본인 등 ' + wonText(m.creditSelf) + ' · 미숙아 ' + wonText(m.creditPremature) + ' · 난임 ' + wonText(m.creditInfertility) + '\n' +
      '· 교육비 세액공제: ' + wonText(e.credit) + ' (공제대상 ' + wonText(e.taxable) + ')\n' +
      '· 합계 세액공제: ' + wonText(r.total);
    lastCard = {
      title: '연말정산 의료비·교육비 세액공제',
      subtitle: cond,
      headline: { label: '합계 세액공제', value: wonText(r.total),
        sub: '의료비 ' + wonText(m.credit) + ' + 교육비 ' + wonText(e.credit) + ' · 총급여 3% 문턱 ' + wonText(m.threshold) },
      rows: [
        { label: '의료비 공제대상', value: wonText(m.totalTaxable) },
        { label: '의료비 세액공제 (15%·20%·30%)', value: wonText(m.credit) },
        { label: '교육비 공제대상', value: wonText(e.taxable) },
        { label: '교육비 세액공제 (15%)', value: wonText(e.credit) },
        { label: '일반 의료비 세액공제', value: wonText(m.creditGeneral) },
        { label: '합계 세액공제', value: wonText(r.total) }
      ],
      notes: [
        r.yearLabel + ' 소득세법 제59조의4 제2항·제3항 기준. 세액공제는 종합소득산출세액 한도 내에서만 적용됩니다.',
        '실손보험금·본인부담상한제 환급금은 의료비에서 차감하고, 안경·산후조리원 비용은 일반 의료비(700만 원 한도)에 합산합니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    var form = $('me-form');
    if (!form) return;

    ['me-salary', 'me-general', 'me-self', 'me-premature', 'me-infertility', 'me-glasses', 'me-glasses-n', 'me-postpartum', 'me-births', 'me-reimbursed',
     'me-edu-self', 'me-edu-minor', 'me-edu-minor-n', 'me-edu-college', 'me-edu-college-n', 'me-edu-special'].forEach(function (id) {
      if ($(id)) UI.bindNumberInput($(id), render);
    });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    ['me-year-2026', 'me-year-2027'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if (SHARE) {
      SHARE.init({
        page: 'medical-education-credit.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        filename: function () { return 'moneylab-medical-education-credit-' + SHARE.stamp() + '.png'; },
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
