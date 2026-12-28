/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, INCOME_TAX_BRACKETS = S.INCOME_TAX_BRACKETS;
var WITHHOLDING_RATES = {
r33: { key: 'r33', incomeRate: 0.03, label: '3.3%', period: '2026년 12월 31일까지 지급분' },
r22: { key: 'r22', incomeRate: 0.02, label: '2.2%', period: '2027년 1월 1일 이후 지급분' }
};
function withholdingOf(gross, rateKey) {
var g = Math.max(0, toNum(gross, 0));
var rate = (WITHHOLDING_RATES[rateKey] || WITHHOLDING_RATES.r33).incomeRate;
var incomeTax = floorTo(g * rate, 10);       // 10원 미만 절사
var localTax = floorTo(incomeTax * 0.1, 10); // 10원 미만 절사
var total = incomeTax + localTax;
return {
gross: won(g),
rateKey: (WITHHOLDING_RATES[rateKey] ? rateKey : 'r33'),
incomeRatePct: rate * 100,
incomeTax: won(incomeTax),
localTax: won(localTax),
totalTax: won(total),
net: won(g - total),
effectiveRatePct: g > 0 ? (total / g) * 100 : 0
};
}
function grossFromNet(targetNet, rateKey) {
var target = Math.max(0, Math.round(toNum(targetNet, 0)));
if (target <= 0) {
var zero = withholdingOf(0, rateKey);
zero.targetNet = target;
zero.feasible = target === 0;
return zero;
}
var lo = target;
var hi = Math.ceil(target / 0.9) + 1000;
var guard = 0;
while (withholdingOf(hi, rateKey).net < target && guard < 60) {
hi = Math.ceil(hi * 1.05) + 1000;
guard++;
}
while (lo < hi) {
var mid = Math.floor((lo + hi) / 2);
if (withholdingOf(mid, rateKey).net >= target) hi = mid;
else lo = mid + 1;
}
var best = lo;
for (var i = 1; i <= 400; i++) {
var cand = best - i;
if (cand < target) break;
if (withholdingOf(cand, rateKey).net >= target) best = cand;
}
var res = withholdingOf(best, rateKey);
res.targetNet = target;
res.feasible = true;
res.surplus = res.net - target;
return res;
}
function incomeTaxOf(taxBase) {
var base = Math.max(0, toNum(taxBase, 0));
for (var i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
var b = INCOME_TAX_BRACKETS[i];
if (base <= b.limit) {
return {
tax: Math.max(0, won(base * b.rate - b.deduction)),
ratePct: b.rate * 100,
deduction: b.deduction,
limit: b.limit
};
}
}
return { tax: 0, ratePct: 6, deduction: 0, limit: 14000000 };
}
function annualSettlement(input) {
var revenue = nonNeg(input.annualRevenue);
var expenseRate = Math.min(Math.max(toNum(input.expenseRatePct, 0), 0), 100);
var deduction = nonNeg(input.deduction);
var rateKey = WITHHOLDING_RATES[input.rateKey] ? input.rateKey : 'r33';
var expense = won(revenue * expenseRate / 100);
var businessIncome = Math.max(0, revenue - expense);
var taxBase = Math.max(0, businessIncome - deduction);
var calc = incomeTaxOf(taxBase);
var localTax = won(calc.tax * 0.1);
var totalTax = calc.tax + localTax;
var prepaid = withholdingOf(revenue, rateKey).totalTax;
var diff = totalTax - prepaid; // 양수면 추가 납부, 음수면 환급
return {
rateKey: rateKey,
revenue: won(revenue),
expenseRatePct: expenseRate,
expense: expense,
businessIncome: businessIncome,
deduction: won(deduction),
taxBase: won(taxBase),
incomeTax: calc.tax,
marginalRatePct: calc.ratePct,
localTax: localTax,
totalTax: totalTax,
prepaid: prepaid,
settle: won(diff),
refund: diff < 0,
effectiveRatePct: revenue > 0 ? (totalTax / revenue) * 100 : 0
};
}
Calc.WITHHOLDING_RATES = WITHHOLDING_RATES;
Calc.withholdingOf = withholdingOf;
Calc.grossFromNet = grossFromNet;
Calc.annualSettlement = annualSettlement;
Calc.incomeTaxOf = incomeTaxOf;
})(typeof globalThis !== 'undefined' ? globalThis : this);
