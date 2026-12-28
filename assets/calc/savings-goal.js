/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var SAVINGS_GOAL = {
maxYears: 50,
maxRatePct: 20,
taxKeys: ['general', 'isa200', 'isa400', 'exempt'],
tax: {
general: { key: 'general', label: '일반과세 15.4%', shortLabel: '일반과세', ratePct: 15.4, isaExempt: 0, note: '이자소득세 14% + 지방소득세 1.4%' },
isa200: { key: 'isa200', label: 'ISA 일반형 (200만 원 비과세 후 9.9%)', shortLabel: 'ISA 일반형', ratePct: 9.9, isaExempt: 2000000, note: '계좌 누적 순이익 200만 원까지 비과세, 초과분 9.9% 분리과세' },
isa400: { key: 'isa400', label: 'ISA 서민·농어민형 (400만 원 비과세 후 9.9%)', shortLabel: 'ISA 서민형', ratePct: 9.9, isaExempt: 4000000, note: '계좌 누적 순이익 400만 원까지 비과세, 초과분 9.9% 분리과세' },
exempt: { key: 'exempt', label: '비과세 0%', shortLabel: '비과세', ratePct: 0, isaExempt: 0, note: '이자 전액 비과세(비과세종합저축 등)' }
}
};
function savingsGoalTaxOf(key) {
return SAVINGS_GOAL.tax[key] || SAVINGS_GOAL.tax.general;
}
function savingsGoalTaxAmount(interest, taxKey) {
var t = savingsGoalTaxOf(taxKey);
var taxable = Math.max(0, nonNeg(interest) - t.isaExempt);
if (taxable <= 0 || t.ratePct <= 0) return 0;
return Math.floor(taxable * t.ratePct / 100);
}
function savingsGoalFactors(months, ratePct, method) {
var n = Math.max(1, Math.round(nonNeg(months)));
var r = Math.max(0, toNum(ratePct, 0));
var i = r / 12 / 100;
var A, B;
if (method === 'simple') {
A = 1 + (r / 100) * (n / 12);
B = n + i * n * (n + 1) / 2;
} else if (i === 0) {
A = 1;
B = n;
} else {
var pow = Math.pow(1 + i, n);
A = pow;
B = (pow - 1) / i * (1 + i);
}
return { n: n, i: i, A: A, B: B };
}
function savingsGoalPlan(current, years, ratePct, method, taxKey, monthly) {
var f = savingsGoalFactors(years * 12, ratePct, method);
var pmt = Math.max(0, Math.round(nonNeg(monthly)));
var cur = Math.max(0, won(nonNeg(current)));
var gross = Math.round(cur * f.A + pmt * f.B);
var principal = Math.round(cur + pmt * f.n);
var interest = Math.max(0, gross - principal);
var tax = savingsGoalTaxAmount(interest, taxKey);
return {
monthly: pmt, gross: gross, principal: principal, interest: interest, tax: tax,
netInterest: interest - tax, net: gross - tax,
currentFuture: Math.round(cur * f.A),
currentInterest: Math.max(0, Math.round(cur * f.A) - cur),
depositInterest: Math.max(0, interest - Math.max(0, Math.round(cur * f.A) - cur))
};
}
function savingsGoalCalc(input) {
input = input || {};
var target = Math.max(0, won(nonNeg(input.target)));
var current = Math.max(0, won(nonNeg(input.current)));
var years = Math.round(toNum(input.years, 0));
if (years < 1) years = 1;
if (years > SAVINGS_GOAL.maxYears) years = SAVINGS_GOAL.maxYears;
var months = years * 12;
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), SAVINGS_GOAL.maxRatePct));
var method = input.method === 'simple' ? 'simple' : 'compound';
var methodLabel = method === 'simple' ? '월납 단리' : '월복리';
var taxKey = SAVINGS_GOAL.tax[input.taxKey] ? input.taxKey : 'general';
var t = savingsGoalTaxOf(taxKey);
var f = savingsGoalFactors(months, ratePct, method);
function planWith(tk, m) { return savingsGoalPlan(current, years, ratePct, method, tk, m); }
function requiredFor(tk) {
if (target <= 0) return 0;
if (planWith(tk, 0).net >= target) return 0;
var tt = savingsGoalTaxOf(tk);
var pmt;
if (tt.ratePct <= 0) {
pmt = (target - current * f.A) / f.B;
} else if (tt.key === 'general') {
var tr = tt.ratePct / 100;
pmt = (target - current * f.A + tr * current * (f.A - 1)) / (f.B - tr * (f.B - f.n));
} else {
var tr2 = tt.ratePct / 100, K = tt.isaExempt || 0;
var pmt0 = Math.max(0, (target - current * f.A) / f.B);
var interest0 = current * (f.A - 1) + pmt0 * (f.B - f.n);
if (interest0 <= K) pmt = pmt0;
else pmt = (target - (1 - tr2) * current * f.A - tr2 * current - tr2 * K) / ((1 - tr2) * f.B + tr2 * f.n);
}
if (!isFinite(pmt) || pmt < 0) pmt = 0;
var m = Math.ceil(pmt - 1e-7);
var guard = 0;
while (planWith(tk, m).net < target && guard < 1000) { m += 1; guard++; }
return m;
}
var monthly = requiredFor(taxKey);
var plan = planWith(taxKey, monthly);
var compare = [];
var generalMonthly = 0;
var currentCompare = null;
for (var k = 0; k < SAVINGS_GOAL.taxKeys.length; k++) {
var tk = SAVINGS_GOAL.taxKeys[k];
var tt = savingsGoalTaxOf(tk);
var tm = requiredFor(tk);
if (tk === 'general') generalMonthly = tm;
var row = {
key: tk, label: tt.shortLabel, fullLabel: tt.label, ratePct: tt.ratePct, isaExempt: tt.isaExempt,
monthly: tm, plan: planWith(tk, tm)
};
compare.push(row);
if (tk === taxKey) currentCompare = row;
}
for (k = 0; k < compare.length; k++) {
compare[k].diffVsGeneral = generalMonthly - compare[k].monthly;
compare[k].totalDiff = compare[k].diffVsGeneral * months;
}
var warnings = [];
if (target <= 0) warnings.push('목표 금액을 1원 이상 입력하면 매달 넣어야 할 금액이 계산됩니다.');
if (target > 0 && current > 0 && planWith(taxKey, 0).net >= target) warnings.push('이미 모은 돈만 굴려도 목표 금액에 도달합니다. 매달 추가 납입은 필요 없습니다.');
if (target > 0 && ratePct === 0) warnings.push('연 수익률이 0%면 이자 없이 원금만 모읍니다.');
if (ratePct > 10) warnings.push('연 10%가 넘는 수익률은 예·적금 금리보다 훨씬 높습니다. ETF·주식 기대수익률로 넣었다면 원금 손실 가능성도 함께 보세요.');
if (taxKey === 'isa200' || taxKey === 'isa400') {
warnings.push('ISA는 계좌 누적 순이익 ' + comma(t.isaExempt) + '원까지 비과세, 초과분 9.9% 분리과세로 단순 적용했습니다(조세특례제한법 제91조의18). 계약기간 3년 이상·1명당 1계좌, 연 2,000만 원·총 1억 원 납입 한도가 있습니다.');
}
if (method === 'simple' && years >= 10) warnings.push('장기간 단리는 복리 효과가 빠져 월복리와 차이가 크게 벌어집니다. 상품의 이자 계산 방식(단리·월복리)을 확인하세요.');
if (monthly >= 10000000) warnings.push('월 납입액이 1,000만 원을 넘습니다. 목표 금액·기간·수익률을 다시 확인하세요.');
var already = target > 0 && monthly === 0;
var verdictKey = target <= 0 ? 'warn' : 'safe';
var verdictLabel = target <= 0 ? '목표 금액을 입력하세요' : (already ? '추가 납입 없이 달성' : ('매달 ' + comma(monthly) + '원'));
return {
valid: target > 0,
target: target, current: current, years: years, months: months, ratePct: ratePct,
method: method, methodLabel: methodLabel,
taxKey: taxKey, taxLabel: t.label, taxShort: t.shortLabel, taxRatePct: t.ratePct, isaExempt: t.isaExempt,
monthly: monthly, already: already,
gross: plan.gross, principal: plan.principal, interest: plan.interest, tax: plan.tax,
netInterest: plan.netInterest, net: plan.net, gap: plan.net - target,
currentFuture: plan.currentFuture, currentInterest: plan.currentInterest, depositInterest: plan.depositInterest,
compare: compare, generalMonthly: generalMonthly, currentCompare: currentCompare,
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
};
}
Calc.SAVINGS_GOAL = SAVINGS_GOAL;
Calc.savingsGoalTaxOf = savingsGoalTaxOf;
Calc.savingsGoalTaxAmount = savingsGoalTaxAmount;
Calc.savingsGoalFactors = savingsGoalFactors;
Calc.savingsGoalPlan = savingsGoalPlan;
Calc.savingsGoalCalc = savingsGoalCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
