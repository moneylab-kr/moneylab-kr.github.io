/* =========================================================
   신용카드·체크카드 연말정산 소득공제 최적화 계산기 (card-deduction.html)
   ---------------------------------------------------------
   계산은 calc-core.js 의 Calc.cardDeductionOptimizeCalc 하나로만 합니다.
   지금까지 사용액의 소득공제를 구한 뒤, 남은 기간 추가 소비 예정액을
   신용카드·체크카드(현금영수증)에 어떻게 나눌지 비교해
   소득공제가 가장 큰 배분(황금비율)을 추천합니다.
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
  function currentMode() {
    return isChecked('cd-mode-monthly') ? 'monthly' : 'total';
  }

  function remainingOf() {
    if (currentMode() === 'monthly') {
      var months = Math.round(Math.max(1, Math.min(val('cd-months'), 12)));
      return Math.round(val('cd-monthly') * months);
    }
    return Math.round(val('cd-remain'));
  }

  function rateOption() {
    var r = selected('cd-rate');
    return (r && r !== 'auto') ? UI.parse(r) : 0;
  }

  function readInput() {
    return {
      salary: val('cd-salary'),
      children: selected('cd-children') || '0',
      credit: val('cd-credit'),
      debit: val('cd-debit'),
      market: val('cd-market'),
      transit: val('cd-transit'),
      culture: val('cd-culture'),
      remaining: remainingOf(),
      marginalRatePct: rateOption()
    };
  }

  /* ---------- 공유 링크 ---------- */
  function contextParams() {
    return {
      salary: String(val('cd-salary')),
      children: selected('cd-children') || '0',
      credit: String(val('cd-credit')),
      debit: String(val('cd-debit')),
      market: String(val('cd-market')),
      transit: String(val('cd-transit')),
      culture: String(val('cd-culture')),
      mode: currentMode(),
      remain: String(val('cd-remain')),
      monthly: String(val('cd-monthly')),
      months: String(val('cd-months')),
      rate: selected('cd-rate') || 'auto'
    };
  }

  function syncMode() {
    var mode = currentMode();
    if ($('cd-panel-total')) $('cd-panel-total').hidden = mode !== 'total';
    if ($('cd-panel-monthly')) $('cd-panel-monthly').hidden = mode !== 'monthly';
  }

  function setMoney(id, value) {
    if (!$('' + id)) return;
    $(id).value = UI.won(value);
  }

  function applyParams(q) {
    var applied = false;
    var MONEY = [
      ['salary', 'cd-salary'], ['credit', 'cd-credit'], ['debit', 'cd-debit'],
      ['market', 'cd-market'], ['transit', 'cd-transit'], ['culture', 'cd-culture'],
      ['remain', 'cd-remain'], ['monthly', 'cd-monthly']
    ];
    for (var i = 0; i < MONEY.length; i++) {
      var key = MONEY[i][0], id = MONEY[i][1];
      if (q[key] == null || q[key] === '' || !$(id)) continue;
      var v = UI.parse(q[key]);
      if (v < 0) continue;
      setMoney(id, v);
      applied = true;
    }
    if (q.children != null && q.children !== '' && $('cd-children')) {
      var ch = Math.round(UI.parse(q.children));
      if (ch >= 0 && ch <= 2) { $('cd-children').value = String(ch); applied = true; }
    }
    if (q.mode === 'total' || q.mode === 'monthly') {
      var radio = $(q.mode === 'monthly' ? 'cd-mode-monthly' : 'cd-mode-total');
      if (radio) { radio.checked = true; applied = true; }
    }
    if (q.months != null && q.months !== '' && $('cd-months')) {
      var m = Math.round(UI.parse(q.months));
      if ([1, 2, 3, 4, 5, 6, 9, 12].indexOf(m) >= 0) { $('cd-months').value = String(m); applied = true; }
    }
    if (q.rate != null && q.rate !== '' && $('cd-rate')) {
      var key = String(q.rate);
      if (key === 'auto' || ['6', '15', '24', '35', '38', '42', '45'].indexOf(key) >= 0) {
        $('cd-rate').value = key;
        applied = true;
      }
    }
    syncMode();
    return applied;
  }

  function recoValues() {
    var out = {};
    if (last && last.valid) {
      out.salary = String(last.salary);
      out.children = String(last.children);
      out.credit = String(last.credit);
      out.debit = String(last.debit);
      out.market = String(last.market);
      out.transit = String(last.transit);
      out.culture = String(last.culture);
    }
    return out;
  }

  /* ---------- 표시 도우미 ---------- */
  function wonText(n) { return UI.won(n) + '원'; }
  function pctText(n, d) { return UI.pct(n, d == null ? 1 : d); }
  function signedWon(n) {
    if (n > 0) return '+' + UI.won(n) + '원';
    if (n < 0) return '-' + UI.won(Math.abs(n)) + '원';
    return '0원';
  }

  /* ---------- SVG 시각화 (50차) — 모든 수치는 Calc.cardDeductionOptimizeCalc 결과를 그대로 사용 ---------- */
  function shortW(n) { return UI.shortWon(n, false); }
  function cultureUsed(r) { return r.underCultureLimit ? r.culture : 0; }

  function beyondByCategory(r) {
    // Calc.cardDeductionCalc 의 cut 계산과 같은 순서(신용 15% → 체크·현금·문화 30% → 전통시장·대중교통 40%)로
    // 최저사용금액(총급여 25%)을 넘은 사용액을 결제수단별로 나눕니다. 막대 표시용 분해이며 공제액 자체는 Calc 값을 그대로 씁니다.
    var t = r.threshold;
    var creditIn = Math.min(r.credit, t);
    var creditOver = Math.max(0, r.credit - creditIn);
    var rem = Math.max(0, t - creditIn);
    var cu = cultureUsed(r);
    var g30 = r.debit + cu;
    var g30In = Math.min(g30, rem);
    var g30Over = Math.max(0, g30 - g30In);
    var debitOver = g30 > 0 ? g30Over * r.debit / g30 : 0;
    var cultureOver = g30 > 0 ? g30Over * cu / g30 : 0;
    rem = Math.max(0, rem - g30In);
    var g40 = r.market + r.transit;
    var specialOver = Math.max(0, g40 - Math.min(g40, rem));
    return { credit: creditOver, debit: debitOver, culture: cultureOver, special: specialOver };
  }

  function approxTextW(s, size) {
    var w = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c > 0x2e80) w += size;
      else if (c === 32) w += size * 0.3;
      else if (c >= 48 && c <= 57) w += size * 0.58;
      else if (c === 44 || c === 46) w += size * 0.3;
      else w += size * 0.62;
    }
    return w;
  }

  function gaugeAria(r) {
    var over = r.exceeded ? Math.max(0, r.spentTotal - r.threshold) : 0;
    var shortfall = Math.max(0, r.threshold - r.spentTotal);
    var head = '총급여 25% 문턱 게이지. 최저사용금액 ' + UI.shortWon(r.threshold) + ', 현재 사용액 ' + UI.shortWon(r.spentTotal) + '. ';
    var mid;
    if (r.exceeded) {
      mid = (over > 0 ? '문턱을 ' + UI.shortWon(over) + ' 초과했습니다. ' : '문턱에 딱 맞게 사용했습니다. ') +
        '한도 적용 전 소득공제는 ' + UI.shortWon(r.raw) + '입니다. ';
    } else {
      mid = '문턱까지 ' + UI.shortWon(shortfall) + ' 남아 소득공제는 0원입니다. ';
    }
    var tail = '지출 구성은 신용카드 ' + UI.shortWon(r.credit) + ', 체크카드·현금영수증 ' + UI.shortWon(r.debit) +
      ', 문화비 ' + UI.shortWon(cultureUsed(r)) + ', 전통시장·대중교통 ' + UI.shortWon(r.market + r.transit) + '입니다.';
    return head + mid + tail;
  }

  function gaugeSvg(r) {
    var W = 260, H = 104;
    var thr = r.threshold, spent = r.spentTotal;
    var over = r.exceeded ? Math.max(0, spent - thr) : 0;
    var shortfall = Math.max(0, thr - spent);
    var scaleMax = Math.max(thr, spent, 1) * 1.03;
    var thrX = Math.min(W, thr / scaleMax * W);
    var spentX = Math.min(W, spent / scaleMax * W);
    var grayW = Math.min(thrX, spentX);
    var b = beyondByCategory(r);
    var order = ['credit', 'debit', 'culture', 'special'];
    var totalOver = b.credit + b.debit + b.culture + b.special;
    var out = [];
    out.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + UI.escape(gaugeAria(r)) + '" preserveAspectRatio="xMidYMid meet">');
    // 1) 25% 문턱 게이지 — 회색(문턱 이내) vs 문턱 초과분(결제수단별 색)
    var spentTxt = '사용 ' + shortW(spent);
    var thrTxt = '문턱 ' + shortW(thr);
    var leftW = approxTextW(spentTxt, 11);
    var thrW = approxTextW(thrTxt, 11);
    var thrLx = thrX - thrW / 2;
    if (thrLx < leftW + 8) {
      if (thrX + 4 >= leftW + 8) thrLx = thrX + 4;
      else thrLx = W - thrW;
    }
    if (thrLx + thrW > W) thrLx = Math.max(leftW + 8, W - thrW);
    if (thrLx < 0) thrLx = 0;
    out.push('<text class="cdv-t-row" x="0" y="12">' + UI.escape(spentTxt) + '</text>');
    out.push('<text class="cdv-t-row" x="' + thrLx.toFixed(1) + '" y="12">' + UI.escape(thrTxt) + '</text>');
    // 오른쪽 끝 라벨은 글리프 여유 1.5만큼 안쪽에 붙입니다.
    out.push('<rect class="cdv-track" x="0" y="18" width="' + W + '" height="18" rx="9"/>');
    if (grayW > 0) out.push('<rect class="cdv-fill cdv-fill--gray" x="0" y="20" width="' + grayW.toFixed(1) + '" height="14" rx="5"/>');
    if (totalOver > 0) {
      var overW = Math.max(0, spentX - thrX);
      var x = thrX + 0.5;
      for (var i = 0; i < order.length; i++) {
        var key = order[i];
        if (!(b[key] > 0)) continue;
        var w = overW * b[key] / totalOver;
        if (w > 0.05) {
          out.push('<rect class="cdv-fill cdv-fill--' + key + '" x="' + (x + 0.3).toFixed(1) + '" y="20" width="' + Math.max(0.5, w - 0.6).toFixed(1) + '" height="14" rx="4"/>');
        }
        x += w;
      }
    }
    out.push('<line class="cdv-mark" x1="' + thrX.toFixed(1) + '" y1="14" x2="' + thrX.toFixed(1) + '" y2="40"/>');
    if (r.exceeded) {
      var capTxt = over > 0 ? '초과 ' + UI.shortWon(over) + ' → 공제 ' + UI.shortWon(r.raw) : '문턱 도달 → 공제 ' + UI.shortWon(r.raw);
      out.push('<text class="cdv-t-cap" x="' + (W - 1.5) + '" y="53" text-anchor="end">' + UI.escape(capTxt) + '</text>');
    } else {
      out.push('<text class="cdv-t-cap" x="' + (W - 1.5) + '" y="53" text-anchor="end">문턱까지 ' + UI.escape(UI.shortWon(shortfall)) + ' 남음</text>');
    }
    // 2) 지출 구성 바 — 현재 사용액 합계의 결제수단별 비중
    out.push('<text class="cdv-t-md" x="0" y="76">지출 구성</text>');
    out.push('<text class="cdv-t-row" x="' + (W - 1.5) + '" y="76" text-anchor="end">합계 ' + UI.escape(shortW(spent)) + '</text>');
    out.push('<rect class="cdv-track" x="0" y="82" width="' + W + '" height="18" rx="9"/>');
    var segs = [['credit', r.credit], ['debit', r.debit], ['culture', cultureUsed(r)], ['special', r.market + r.transit]];
    if (spent > 0) {
      var cx = 0;
      for (var k = 0; k < segs.length; k++) {
        if (!(segs[k][1] > 0)) continue;
        var sw = segs[k][1] / spent * W;
        if (sw > 0.05) {
          out.push('<rect class="cdv-fill cdv-fill--' + segs[k][0] + '" x="' + (cx + 0.4).toFixed(1) + '" y="84" width="' + Math.max(0.5, sw - 0.8).toFixed(1) + '" height="14" rx="4"/>');
        }
        cx += sw;
      }
    } else {
      out.push('<text class="cdv-t-cap" x="' + (W / 2) + '" y="95" text-anchor="middle">사용액 0원</text>');
    }
    out.push('</svg>');
    return out.join('');
  }

  function gaugeLegendHtml(r) {
    var CD = Calc.CARD_DEDUCTION || {};
    var items = [];
    items.push('<li><span class="cdv-dot cdv-dot--gray"></span>회색 문턱 이내 0%</li>');
    items.push('<li><span class="cdv-dot cdv-dot--credit"></span>신용카드 ' + UI.escape(String(CD.creditRatePct)) + '%</li>');
    items.push('<li><span class="cdv-dot cdv-dot--debit"></span>체크·현금 ' + UI.escape(String(CD.debitRatePct)) + '%</li>');
    var cul = '<li><span class="cdv-dot cdv-dot--culture"></span>문화비 ' + UI.escape(String(CD.cultureRatePct)) + '%';
    if (!r.underCultureLimit) cul += ' <span class="cdv-off">(' + UI.escape(shortW(CD.cultureSalaryLimit)) + '↑ 제외)</span>';
    cul += '</li>';
    items.push(cul);
    var rateTxt = CD.marketRatePct === CD.transitRatePct ? String(CD.marketRatePct) : (CD.marketRatePct + '/' + CD.transitRatePct);
    items.push('<li><span class="cdv-dot cdv-dot--special"></span>전통시장·대중교통 ' + UI.escape(rateTxt) + '%</li>');
    return items.join('');
  }

  function compareAria(list) {
    var parts = [];
    for (var i = 0; i < list.length; i++) {
      parts.push(list[i].label + ' ' + wonText(list[i].value));
    }
    return '전략별 예상 절세액 비교. ' + parts.join(', ') + '.';
  }

  function saveCompareSvg(r) {
    var W = 260, H = 164, rowH = 33;
    var list = [{ key: 'now', label: '현재 사용액 그대로', value: r.taxSaveBefore.total, tone: 'gray' }];
    for (var i = 0; i < r.rows.length; i++) {
      var row = r.rows[i];
      var tone = row.key === 'golden' ? 'golden' : row.key === 'allCredit' ? 'credit' : row.key === 'allDebit' ? 'debit' : 'culture';
      list.push({ key: row.key, label: row.label, value: row.taxSaveTotal, tone: tone });
    }
    var maxV = 0;
    for (i = 0; i < list.length; i++) if (list[i].value > maxV) maxV = list[i].value;
    var denom = maxV > 0 ? maxV : 1;
    var out = [];
    out.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + UI.escape(compareAria(list)) + '" preserveAspectRatio="xMidYMid meet">');
    for (i = 0; i < list.length; i++) {
      var it = list[i];
      var off = 2 + i * rowH;
      var gold = it.key === 'golden' ? ' is-gold' : '';
      out.push('<text class="cdv-t-row' + gold + '" x="0" y="' + (off + 11) + '">' + UI.escape(it.label) + '</text>');
      out.push('<text class="cdv-t-num' + gold + '" x="' + (W - 1.5) + '" y="' + (off + 11) + '" text-anchor="end">' + UI.escape(wonText(it.value)) + '</text>');
      out.push('<rect class="cdv-track" x="0" y="' + (off + 15) + '" width="' + W + '" height="10" rx="5"/>');
      var bw = it.value > 0 ? Math.min(W, Math.max(1.5, it.value / denom * W)) : 0;
      if (bw > 0) {
        out.push('<rect class="cdv-bar cdv-bar--' + it.tone + '" x="0" y="' + (off + 15) + '" width="' + bw.toFixed(1) + '" height="10" rx="5"><title>' + UI.escape(it.label + ' ' + wonText(it.value)) + '</title></rect>');
      }
    }
    out.push('</svg>');
    return out.join('');
  }

  function renderCharts(r) {
    if (!r || !r.valid) {
      UI.text('out-cd-gauge-meta', '—');
      UI.html('cd-gauge-svg', '<p class="cdv__empty">총급여를 입력하면 25% 문턱 게이지와 지출 구성 막대가 표시됩니다.</p>');
      UI.html('cd-gauge-legend', '');
      UI.html('cd-save-svg', '<p class="cdv__empty">총급여를 입력하면 전략별 예상 절세액 비교가 표시됩니다.</p>');
      return;
    }
    UI.text('out-cd-gauge-meta', verdictOf(r));
    UI.html('cd-gauge-svg', gaugeSvg(r));
    UI.html('cd-gauge-legend', gaugeLegendHtml(r));
    UI.html('cd-save-svg', saveCompareSvg(r));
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

  function verdictOf(r) {
    if (!r || !r.valid) return '—';
    if (r.capReached) return '한도 도달';
    if (r.exceeded) return '문턱 초과';
    if (r.thresholdReachable) return '문턱 도달 가능';
    return '문턱 미달';
  }

  function setBadge(r) {
    var el = $('out-cd-verdict');
    if (!el) return;
    if (el.classList) {
      el.classList.remove('badge--safe');
      el.classList.remove('badge--warn');
      el.classList.remove('badge--over');
      el.classList.remove('badge--isa');
      if (r && r.valid) {
        if (r.capReached || r.exceeded) el.classList.add('badge--safe');
        else if (r.thresholdReachable) el.classList.add('badge--warn');
        else el.classList.add('badge--over');
      }
    }
    el.textContent = verdictOf(r);
  }

  function partsHtml(r) {
    var parts = r.parts;
    var cultureNote = r.underCultureLimit ? '총급여 7,000만 원 이하 · 30%' : '총급여 7,000만 원 초과 · 반영 안 됨';
    var rows = [
      ['신용카드', wonText(r.credit), '15%', wonText(parts.credit), ''],
      ['체크카드·현금영수증', wonText(r.debit), '30%', wonText(parts.debit), ''],
      ['전통시장', wonText(r.market), '40%', wonText(parts.market), '추가 한도 대상'],
      ['대중교통', wonText(r.transit), '40%', wonText(parts.transit), '추가 한도 대상'],
      ['도서·공연·미술관 등 문화비', wonText(r.culture), r.underCultureLimit ? '30%' : '—', wonText(parts.culture), cultureNote]
    ];
    var html = rows.map(function (row) {
      return '<tr><td>' + UI.escape(row[0]) + '</td><td>' + UI.escape(row[1]) + '</td><td>' + UI.escape(row[2]) +
        '</td><td>' + UI.escape(row[3]) + '</td><td>' + UI.escape(row[4]) + '</td></tr>';
    }).join('');

    html += '<tr><td>공제액 합계</td><td>' + UI.escape(wonText(r.spentTotal)) + '</td><td>—</td><td>' + UI.escape(wonText(parts.credit + parts.debit + parts.culture + parts.market + parts.transit)) + '</td><td></td></tr>';
    html += '<tr><td>최저사용금액 차감</td><td>' + UI.escape(wonText(r.threshold)) + '</td><td>공제율 낮은 순</td><td>−' + UI.escape(wonText(r.cut)) + '</td><td>총급여의 25%</td></tr>';
    html += '<tr><td>기본 한도 적용</td><td>한도 ' + UI.escape(wonText(r.baseLimit)) + '</td><td>—</td><td>' + UI.escape(wonText(r.baseDeduction)) + '</td><td>초과분 ' + UI.escape(wonText(Math.max(0, r.raw - r.baseLimit))) + '</td></tr>';
    html += '<tr><td>추가 한도 적용</td><td>한도 ' + UI.escape(wonText(r.extraCap)) + ' · 대상 ' + UI.escape(wonText(r.extraPool)) + '</td><td>—</td><td>' + UI.escape(wonText(r.extra)) + '</td><td>전통시장·대중교통·문화비</td></tr>';
    html += '<tr class="is-highlight"><td>현재 사용액 기준 소득공제</td><td>' + UI.escape(wonText(r.spentTotal)) + '</td><td>—</td><td>' + UI.escape(wonText(r.deductibleBefore)) + '</td><td>절세 ' + UI.escape(wonText(r.taxSaveBefore.total)) + '</td></tr>';
    return html;
  }

  function simHtml(r) {
    return r.rows.map(function (row) {
      return '<tr' + (row.key === 'golden' ? ' class="is-highlight"' : '') + '><td>' + UI.escape(row.label) + '</td><td>' + UI.escape(wonText(row.creditAdd)) +
        '</td><td>' + UI.escape(wonText(row.debitAdd)) + '</td><td>' + UI.escape(wonText(row.deductible)) +
        '</td><td>' + UI.escape(signedWon(row.extraDeductible)) + '</td><td>' + UI.escape(signedWon(row.extraTaxSave)) + '</td></tr>';
    }).join('');
  }

  function goldenNote(r) {
    if (!r.valid) return '총급여를 입력하면 남은 금액의 신용카드·체크카드 배분을 추천합니다.';
    if (r.remaining <= 0) return '남은 기간 추가 소비 예정액을 입력하면 추천 배분과 비교표가 채워집니다.';
    if (r.capReached) return '이미 소득공제 한도(기본 한도 + 추가 한도)를 채워 남은 금액을 어느 카드로 써도 소득공제는 늘지 않습니다.';
    if (r.credit > r.threshold) {
      return '이미 신용카드 사용액이 최저사용금액(' + wonText(r.threshold) + ')을 넘었습니다. 추가 신용카드 사용분은 15%만 적용되므로 남은 금액 ' + wonText(r.remaining) + '은 전부 체크카드·현금영수증(30%)이 유리합니다.';
    }
    if (r.creditRoom >= r.remaining) {
      return '남은 금액 ' + wonText(r.remaining) + ' 전액을 신용카드로 써도 최저사용금액(' + wonText(r.threshold) + ') 이하입니다. 문턱 안에서는 신용카드와 체크카드의 소득공제 결과가 같으니 신용카드 포인트·실적을 챙기세요.';
    }
    return '최저사용금액(' + wonText(r.threshold) + ')까지 ' + wonText(r.creditRoom) + '은 신용카드로 써도 체크카드와 소득공제 결과가 같습니다. 남은 ' + wonText(r.remaining - r.creditRoom) + '은 체크카드·현금영수증(30%)으로 쓰는 것이 신용카드(15%)보다 유리합니다.';
  }

  function goldenNote2(r) {
    if (!r.valid || r.remaining <= 0) return '';
    if (r.capReached) return '한도 도달 상태에서는 배분 비율이 결과를 바꾸지 않습니다.';
    if (r.thresholdReachable && !r.exceededAfter) return '이 배분으로도 최저사용금액에 ' + wonText(r.afterShortfall) + ' 모자랍니다. 소득공제는 0원입니다.';
    if (r.exceededAfter && !r.exceeded) return '이 배분으로 최저사용금액을 넘겨 소득공제가 시작됩니다.';
    return '신용카드 사용액을 최저사용금액 이내로 두는 것이 핵심입니다.';
  }

  function summaryText(r) {
    if (!r.valid) return '총급여를 입력하면 최저사용금액(총급여의 25%)과 예상 소득공제액을 계산합니다.';
    if (r.remaining <= 0) {
      return '총급여의 25%인 ' + wonText(r.threshold) + '이 최저사용금액입니다. 지금까지 ' + wonText(r.spentTotal) +
        '을 써서 예상 소득공제는 ' + wonText(r.deductibleBefore) + ', 예상 절세액은 ' + wonText(r.taxSaveBefore.total) + '입니다.';
    }
    if (r.capReached) {
      return '지금까지 사용액으로 이미 소득공제 한도(' + wonText(r.maxTotalDeductible) + ')를 채워 예상 소득공제는 ' +
        wonText(r.deductibleBefore) + '입니다. 남은 금액을 더 써도 소득공제는 늘지 않습니다.';
    }
    var head = '남은 ' + wonText(r.remaining) + '은 신용카드 ' + wonText(r.goldenCreditAdd) + ' + 체크카드·현금영수증 ' + wonText(r.goldenDebitAdd) +
      '으로 나눠 쓰는 것이 가장 유리합니다. ';
    if (r.extraDeductible > 0) {
      head += '예상 소득공제는 ' + wonText(r.deductibleBefore) + ' → ' + wonText(r.deductibleAfter) + ' (' + signedWon(r.extraDeductible) +
        '), 예상 절세액은 ' + signedWon(r.extraTaxSave) + ' 늘어납니다.';
    } else if (r.afterShortfall > 0) {
      head += '남은 금액을 모두 써도 최저사용금액에 ' + wonText(r.afterShortfall) + ' 모자라 소득공제는 0원입니다.';
    } else {
      head += '지금 조건에서는 추가 소득공제가 늘지 않습니다.';
    }
    return head;
  }

  /* ---------- 공유 요약·카드 ---------- */
  function buildShare() {
    var r = last;
    if (!r || !r.valid) { lastSummary = ''; lastCard = null; return; }
    var cond = '총급여 ' + wonText(r.salary) + ' (자녀 ' + r.children + '명) · 신용 ' + wonText(r.credit) + ' · 체크·현금 ' + wonText(r.debit) +
      ' · 전통시장 ' + wonText(r.market) + ' · 대중교통 ' + wonText(r.transit) + ' · 문화비 ' + wonText(r.culture) + ' → 남은 ' + wonText(r.remaining);
    lastSummary =
      '[세후지갑 카드 소득공제 최적화]\n' +
      '조건: ' + cond + '\n' +
      '· 최저사용금액(총급여 25%) ' + wonText(r.threshold) + ' · 현재 사용액 ' + wonText(r.spentTotal) + (r.exceeded ? ' (문턱 초과)' : ' (문턱 미달)') + '\n' +
      '· 추천 배분: 신용카드 ' + wonText(r.goldenCreditAdd) + ' + 체크카드·현금영수증 ' + wonText(r.goldenDebitAdd) + '\n' +
      '· 예상 소득공제 ' + wonText(r.deductibleBefore) + ' → ' + wonText(r.deductibleAfter) + ' (' + signedWon(r.extraDeductible) + ')\n' +
      '· 예상 절세액 ' + wonText(r.taxSaveBefore.total) + ' → ' + wonText(r.taxSaveAfter.total) + ' (' + signedWon(r.extraTaxSave) + ', 한계세율 ' + pctText(r.taxSaveAfter.effectivePct, 1) + ')';

    lastCard = {
      title: '카드 소득공제 최적화',
      subtitle: cond,
      headline: {
        label: '추천 배분 후 예상 소득공제',
        value: wonText(r.deductibleAfter),
        sub: '신용 ' + wonText(r.goldenCreditAdd) + ' + 체크 ' + wonText(r.goldenDebitAdd) + ' · 예상 절세 ' + wonText(r.taxSaveAfter.total)
      },
      rows: [
        { label: '최저사용금액 (총급여 25%)', value: wonText(r.threshold) },
        { label: '현재까지 사용액', value: wonText(r.spentTotal) },
        { label: '현재 사용액 기준 소득공제', value: wonText(r.deductibleBefore) },
        { label: '추천 배분 후 소득공제', value: wonText(r.deductibleAfter) },
        { label: '추가 소득공제', value: signedWon(r.extraDeductible) },
        { label: '예상 절세액 (소득세+지방세)', value: wonText(r.taxSaveAfter.total) },
        { label: '적용 한계세율', value: pctText(r.taxSaveAfter.effectivePct, 1) + ' (소득세 ' + pctText(r.marginalRatePct, 0) + ')' }
      ],
      notes: [
        '2026년 귀속 신용카드 등 소득공제 기준입니다. 최저사용금액(총급여 25%)은 공제율이 낮은 신용카드 사용분부터 차감합니다.',
        '예상 절세액 = 소득공제액 × 한계세율(소득세 + 지방소득세 10%). 실제 연말정산 결과는 다른 공제·세액공제에 따라 달라집니다.'
      ],
      dateLabel: (SHARE ? SHARE.koToday() : '')
    };
  }

  /* ---------- 계산·표시 ---------- */
  function render() {
    syncMode();
    var input = readInput();
    var r = Calc.cardDeductionOptimizeCalc(input);
    last = r;
    lastInput = input;

    var statIds = ['out-cd-threshold', 'out-cd-remaining', 'out-cd-spent', 'out-cd-limit',
      'out-cd-before', 'out-cd-after', 'out-cd-save', 'out-cd-rate'];

    if (!r.valid) {
      setBadge(r);
      UI.text('out-cd-hero-label', '추천 배분 후 예상 소득공제');
      UI.text('out-cd-hero', '—');
      UI.text('out-cd-hero-sub', '총급여를 입력하면 최저사용금액과 예상 소득공제액을 계산합니다.');
      statIds.forEach(function (id) { UI.text(id, '—'); });
      UI.html('cd-parts-body', '');
      UI.html('cd-sim-body', '');
      UI.text('out-cd-golden', '—');
      UI.text('out-cd-golden-share', '—');
      UI.text('out-cd-golden-note', goldenNote(r));
      UI.text('out-cd-golden-note2', '');
      if ($('out-cd-golden-fill') && $('out-cd-golden-fill').style) $('out-cd-golden-fill').style.width = '0%';
      UI.text('cd-summary', summaryText(r));
      renderCharts(null);
      listWarnings('cd-warning', r.warnings);
      buildShare();
      if (SHARE) SHARE.syncReco();
      return;
    }

    setBadge(r);
    UI.text('out-cd-hero-label', '추천 배분 후 예상 소득공제');
    UI.text('out-cd-hero', wonText(r.deductibleAfter));
    UI.text('out-cd-hero-sub', '현재 ' + wonText(r.deductibleBefore) + ' → ' + signedWon(r.extraDeductible) +
      ' · 예상 절세 ' + wonText(r.taxSaveAfter.total) + ' (한계세율 ' + pctText(r.taxSaveAfter.effectivePct, 1) + ')');

    UI.text('out-cd-threshold', wonText(r.threshold));
    UI.text('out-cd-remaining', r.remainingToThreshold > 0 ? wonText(r.remainingToThreshold) + ' 부족' : '초과');
    UI.text('out-cd-spent', wonText(r.spentTotal));
    UI.text('out-cd-limit', wonText(r.baseLimit) + ' + 추가 ' + wonText(r.extraCap));
    UI.text('out-cd-before', wonText(r.deductibleBefore));
    UI.text('out-cd-after', wonText(r.deductibleAfter));
    UI.text('out-cd-save', wonText(r.taxSaveAfter.total));
    UI.text('out-cd-rate', pctText(r.taxSaveAfter.effectivePct, 1) + ' (' + (r.marginalRateSource === 'auto' ? '자동 추정' : '직접 선택') + ')');

    UI.text('out-cd-golden', '신용 ' + wonText(r.goldenCreditAdd) + ' + 체크 ' + wonText(r.goldenDebitAdd));
    UI.text('out-cd-golden-share', r.remaining > 0 ? '신용 ' + pctText(r.goldenCreditSharePct, 0) + ' · 체크 ' + pctText(100 - r.goldenCreditSharePct, 0) : '—');
    if ($('out-cd-golden-fill') && $('out-cd-golden-fill').style) {
      $('out-cd-golden-fill').style.width = (r.remaining > 0 ? Math.max(0, Math.min(100, r.goldenCreditSharePct)) : 0) + '%';
    }
    UI.text('out-cd-golden-note', goldenNote(r));
    UI.text('out-cd-golden-note2', goldenNote2(r));

    UI.html('cd-parts-body', partsHtml(r));
    UI.html('cd-sim-body', simHtml(r));
    renderCharts(r);
    UI.text('cd-summary', summaryText(r));
    listWarnings('cd-warning', r.warnings);
    buildShare();
    if (SHARE) SHARE.syncReco();
  }

  /* ---------- 초기화 ---------- */
  function init() {
    if (typeof Calc === 'undefined' || typeof UI === 'undefined') return;
    if (!$('cd-form')) return;

    ['cd-salary', 'cd-credit', 'cd-debit', 'cd-market', 'cd-transit', 'cd-culture',
      'cd-remain', 'cd-monthly'].forEach(function (id) {
      UI.bindNumberInput($(id), render);
    });

    var form = $('cd-form');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    UI.bindChips(form, render);

    if (SHARE) {
      SHARE.init({
        page: 'card-deduction.html',
        context: contextParams,
        apply: applyParams,
        summary: function () { return lastSummary; },
        card: function () { return lastCard; },
        values: recoValues,
        filename: function () { return 'moneylab-card-deduction-' + SHARE.stamp() + '.png'; },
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
