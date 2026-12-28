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
var FIXED_COST = {
maxYears: 50,
maxRatePct: 20,
minWage2027: 10700,
minWage2026: 10320,
periodYears: [1, 3, 5, 10, 20],
rateGrid: [2.5, 3.5, 5, 7],
items: [
{ key: 'ott', label: 'OTT·구독료' },
{ key: 'coffee', label: '커피·카페' },
{ key: 'delivery', label: '배달·외식' },
{ key: 'telecom', label: '통신비' },
{ key: 'other', label: '기타 고정비' }
],
presets: {
ottDelivery: { key: 'ottDelivery', label: 'OTT 2개+배달 주2회', amounts: { ott: 25000, coffee: 0, delivery: 40000, telecom: 0, other: 0 } },
coffeeTelecom: { key: 'coffeeTelecom', label: '커피+통신비', amounts: { ott: 0, coffee: 40000, delivery: 0, telecom: 20000, other: 0 } },
all: { key: 'all', label: '전체 점검 (OTT·커피·배달·통신)', amounts: { ott: 25000, coffee: 40000, delivery: 40000, telecom: 20000, other: 0 } },
light: { key: 'light', label: '3만 원 가볍게', amounts: { ott: 10000, coffee: 20000, delivery: 0, telecom: 0, other: 0 } }
}
};
function fixedCostSavingCalc(input) {
input = input || {};
var amounts = {};
var monthly = 0;
for (var q = 0; q < FIXED_COST.items.length; q++) {
var k = FIXED_COST.items[q].key;
var v = Math.max(0, won(nonNeg(input[k])));
amounts[k] = v;
monthly += v;
}
var years = Math.round(toNum(input.years, 0));
if (years < 1) years = 1;
if (years > FIXED_COST.maxYears) years = FIXED_COST.maxYears;
var months = years * 12;
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), FIXED_COST.maxRatePct));
var method = input.method === 'simple' ? 'simple' : 'compound';
var methodLabel = method === 'simple' ? '월납 단리' : '월복리';
var taxKey = SAVINGS_GOAL.tax[input.taxKey] ? input.taxKey : 'general';
var t = savingsGoalTaxOf(taxKey);
var annual = monthly * 12;
var minWage = FIXED_COST.minWage2027;
var hoursPerMonth = monthly / minWage;
var hoursPerYear = annual / minWage;
function planAt(yrs, tk) { return savingsGoalPlan(0, yrs, ratePct, method, tk, monthly); }
var plan = planAt(years, taxKey);
var periods = [];
for (var p = 0; p < FIXED_COST.periodYears.length; p++) {
var py = FIXED_COST.periodYears[p];
var pp = planAt(py, taxKey);
periods.push({
years: py, months: py * 12, principal: pp.principal, interest: pp.interest,
tax: pp.tax, netInterest: pp.netInterest, net: pp.net,
growthPct: pp.principal > 0 ? (pp.net - pp.principal) / pp.principal * 100 : 0
});
}
var taxCompare = [];
var generalNet = 0;
for (var i = 0; i < SAVINGS_GOAL.taxKeys.length; i++) {
var tk = SAVINGS_GOAL.taxKeys[i];
var tt = savingsGoalTaxOf(tk);
var tp = planAt(years, tk);
if (tk === 'general') generalNet = tp.net;
taxCompare.push({
key: tk, label: tt.shortLabel, fullLabel: tt.label, ratePct: tt.ratePct, isaExempt: tt.isaExempt,
tax: tp.tax, net: tp.net, netInterest: tp.netInterest
});
}
for (i = 0; i < taxCompare.length; i++) taxCompare[i].diffVsGeneral = taxCompare[i].net - generalNet;
var simplePlan = savingsGoalPlan(0, years, ratePct, 'simple', taxKey, monthly);
var compoundPlan = savingsGoalPlan(0, years, ratePct, 'compound', taxKey, monthly);
var methodDiff = compoundPlan.net - simplePlan.net;
var rateRows = [];
for (var r = 0; r < FIXED_COST.rateGrid.length; r++) {
var rg = FIXED_COST.rateGrid[r];
var rp = savingsGoalPlan(0, years, rg, method, taxKey, monthly);
rateRows.push({ ratePct: rg, net: rp.net, interest: rp.interest, tax: rp.tax, netInterest: rp.netInterest });
}
var warnings = [];
if (monthly <= 0) warnings.push('줄이기로 한 월 고정비를 1원 이상 입력하면 모아지는 돈이 계산됩니다.');
if (monthly > 0 && monthly < 30000) warnings.push('월 절감액 ' + comma(monthly) + '원은 1년에 ' + comma(annual) + '원, 2027년 최저시급 10,700원으로 ' + (Math.round(hoursPerYear * 10) / 10) + '시간입니다. 작아 보여도 적립하면 불어납니다.');
if (ratePct === 0) warnings.push('연 수익률이 0%면 이자 없이 절감액 원금만 모읍니다.');
if (ratePct > 10) warnings.push('연 10%가 넘는 수익률은 예·적금 금리보다 훨씬 높습니다. ETF·주식 기대수익률로 넣었다면 원금 손실 가능성도 함께 보세요.');
if (taxKey === 'isa200' || taxKey === 'isa400') warnings.push('ISA는 계좌 누적 순이익 ' + comma(t.isaExempt) + '원까지 비과세, 초과분 9.9% 분리과세로 단순 적용했습니다(조세특례제한법 제91조의18). 계약기간 3년 이상·1명당 1계좌, 연 2,000만 원·총 1억 원 납입 한도가 있습니다.');
if (method === 'simple' && years >= 10) warnings.push('장기간 단리는 복리 효과가 빠져 월복리와 차이가 크게 벌어집니다. 적립식 상품의 이자 계산 방식을 확인하세요.');
if (monthly >= 5000000) warnings.push('월 절감액이 500만 원을 넘습니다. 항목별 금액을 다시 확인하세요.');
var verdictKey = monthly <= 0 ? 'warn' : 'safe';
var verdictLabel = monthly <= 0 ? '절감액을 입력하세요' : ('월 ' + comma(monthly) + '원 · 연 ' + comma(annual) + '원');
return {
valid: monthly > 0,
amounts: amounts, monthly: monthly, annual: annual,
minWage: minWage, hoursPerMonth: hoursPerMonth, hoursPerYear: hoursPerYear,
years: years, months: months, ratePct: ratePct, method: method, methodLabel: methodLabel,
taxKey: taxKey, taxLabel: t.label, taxShort: t.shortLabel, taxRatePct: t.ratePct, isaExempt: t.isaExempt,
principal: plan.principal, interest: plan.interest, tax: plan.tax, netInterest: plan.netInterest, net: plan.net,
growthPct: plan.principal > 0 ? (plan.net - plan.principal) / plan.principal * 100 : 0,
periods: periods, taxCompare: taxCompare, rateRows: rateRows,
simpleNet: simplePlan.net, compoundNet: compoundPlan.net, methodDiff: methodDiff,
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
};
}
Calc.SAVINGS_GOAL = SAVINGS_GOAL;
Calc.savingsGoalTaxOf = savingsGoalTaxOf;
Calc.savingsGoalTaxAmount = savingsGoalTaxAmount;
Calc.savingsGoalFactors = savingsGoalFactors;
Calc.savingsGoalPlan = savingsGoalPlan;
Calc.FIXED_COST = FIXED_COST;
Calc.fixedCostSavingCalc = fixedCostSavingCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
