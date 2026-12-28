/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma, incomeTaxBracketOf = S.incomeTaxBracketOf, earnedIncomeDeduction = S.earnedIncomeDeduction;
var CARD_DEDUCTION = {
creditRatePct: 15,
debitRatePct: 30,
cultureRatePct: 30,
marketRatePct: 40,
transitRatePct: 40,
thresholdPct: 25,
cultureSalaryLimit: 70000000,
baseLimitLow: [3000000, 3500000, 4000000],   // 총급여 7,000만 원 이하: 자녀 0·1·2명 이상
baseLimitHigh: [2500000, 2750000, 3000000],  // 총급여 7,000만 원 초과
extraLimitLow: 3000000,
extraLimitHigh: 2000000
};
function cardDeductionCalc(input) {
input = input || {};
var salary = won(nonNeg(input.salary));
var children = Math.round(Math.max(0, Math.min(toNum(input.children, 0), 2)));
var credit = won(nonNeg(input.credit));
var debit = won(nonNeg(input.debit));
var market = won(nonNeg(input.market));
var transit = won(nonNeg(input.transit));
var culture = won(nonNeg(input.culture));
var underCultureLimit = salary > 0 && salary <= CARD_DEDUCTION.cultureSalaryLimit;
var cultureUse = underCultureLimit ? culture : 0;
var limitIndex = children >= 2 ? 2 : children;
var lowSalary = salary > 0 && salary <= CARD_DEDUCTION.cultureSalaryLimit;
var baseLimit = lowSalary ? CARD_DEDUCTION.baseLimitLow[limitIndex] : CARD_DEDUCTION.baseLimitHigh[limitIndex];
var extraCap = lowSalary ? CARD_DEDUCTION.extraLimitLow : CARD_DEDUCTION.extraLimitHigh;
var threshold = won(salary * CARD_DEDUCTION.thresholdPct / 100);
var totalSpent = credit + debit + cultureUse + market + transit;
var parts = {
credit: Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100),
debit: Math.floor(debit * CARD_DEDUCTION.debitRatePct / 100),
culture: Math.floor(cultureUse * CARD_DEDUCTION.cultureRatePct / 100),
market: Math.floor(market * CARD_DEDUCTION.marketRatePct / 100),
transit: Math.floor(transit * CARD_DEDUCTION.transitRatePct / 100)
};
var sum = parts.credit + parts.debit + parts.culture + parts.market + parts.transit;
var cut = 0;
if (threshold <= 0) {
cut = 0;
} else if (threshold <= credit) {
cut = Math.floor(threshold * CARD_DEDUCTION.creditRatePct / 100);
} else if (threshold <= credit + debit + cultureUse) {
cut = Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100) +
Math.floor((threshold - credit) * CARD_DEDUCTION.debitRatePct / 100);
} else if (threshold <= totalSpent) {
cut = Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100) +
Math.floor((debit + cultureUse) * CARD_DEDUCTION.debitRatePct / 100) +
Math.floor((threshold - credit - debit - cultureUse) * CARD_DEDUCTION.marketRatePct / 100);
} else {
cut = sum;   // 사용액이 총급여의 25%를 넘지 않으면 공제 없음
}
var raw = Math.max(0, sum - cut);
var baseDeduction = Math.min(raw, baseLimit);
var excessOverLimit = Math.max(0, raw - baseLimit);
var extraPool = parts.market + parts.transit + parts.culture;
var extra = Math.min(excessOverLimit, extraCap, extraPool);
var deductible = baseDeduction + extra;
var warnings = [];
if (salary <= 0) {
warnings.push('총급여를 입력하면 최저사용금액(총급여의 25%)과 기본 한도가 정해집니다.');
}
if (salary > 0 && totalSpent < threshold) {
warnings.push('사용액이 총급여의 25%(' + comma(threshold) + '원)에 ' + comma(threshold - totalSpent) + '원 모자라 소득공제가 0원입니다.');
}
if (salary > CARD_DEDUCTION.cultureSalaryLimit && culture > 0) {
warnings.push('총급여가 7,000만 원을 넘으면 문화체육 사용분은 별도 30%로 공제되지 않습니다. 결제 수단별 금액(신용카드·체크카드)에 넣어 주세요.');
}
if (excessOverLimit > extra) {
warnings.push('기본 한도를 넘은 ' + comma(excessOverLimit) + '원 가운데 ' + comma(extra) + '원만 추가공제되었습니다. 남은 ' + comma(excessOverLimit - extra) + '원은 공제되지 않습니다.');
}
return {
salary: salary,
children: children,
credit: credit,
debit: debit,
market: market,
transit: transit,
culture: culture,
cultureUse: cultureUse,
underCultureLimit: underCultureLimit,
threshold: threshold,
totalSpent: totalSpent,
remainingToThreshold: Math.max(0, threshold - totalSpent),
baseLimit: baseLimit,
extraCap: extraCap,
parts: parts,
cut: cut,
raw: raw,
baseDeduction: baseDeduction,
excessOverLimit: excessOverLimit,
extraPool: extraPool,
extra: extra,
deductible: deductible,
effectivePct: totalSpent > 0 ? (deductible / totalSpent * 100) : 0,
taxSaveLow: Math.round(deductible * 0.066),
taxSaveMid: Math.round(deductible * 0.165),
taxSaveHigh: Math.round(deductible * 0.264),
warnings: warnings
};
}
var CARD_OPT = {
year: 2026,
rateOptions: [6, 15, 24, 35, 38, 42, 45],
incomeDeductionBasic: 1500000,
localTaxRatePct: 10,
strategyLabels: {
golden: '문턱까지 신용 + 나머지 체크 (추천)',
allCredit: '전부 신용카드',
allDebit: '전부 체크카드·현금영수증',
keepMix: '지금 비율 유지'
}
};
function estimatedMarginalRatePct(salary) {
var g = nonNeg(salary);
if (g <= 0) return 6;
var base = Math.max(0, g - earnedIncomeDeduction(g) - CARD_OPT.incomeDeductionBasic);
return incomeTaxBracketOf(base).rate * 100;
}
function deductionTaxSaveOf(deductible, ratePct) {
var d = Math.max(0, toNum(deductible, 0));
var r = Math.max(0, toNum(ratePct, 0));
var income = Math.round(d * r / 100);
var local = Math.round(income * CARD_OPT.localTaxRatePct / 100);
return {
ratePct: r,
effectivePct: r * (1 + CARD_OPT.localTaxRatePct / 100),
income: income,
local: local,
total: income + local
};
}
function cardDeductionOptimizeCalc(input) {
input = input || {};
var salary = won(nonNeg(input.salary));
var children = Math.round(Math.max(0, Math.min(toNum(input.children, 0), 2)));
var credit = won(nonNeg(input.credit));
var debit = won(nonNeg(input.debit));
var market = won(nonNeg(input.market));
var transit = won(nonNeg(input.transit));
var culture = won(nonNeg(input.culture));
var remaining = won(nonNeg(input.remaining));
var before = cardDeductionCalc({
salary: salary, children: children, credit: credit, debit: debit,
market: market, transit: transit, culture: culture
});
var manualRate = toNum(input.marginalRatePct, 0);
var autoRate = estimatedMarginalRatePct(salary);
var ratePct = manualRate > 0 ? manualRate : autoRate;
var rateSource = manualRate > 0 ? 'manual' : 'auto';
var beforeSave = deductionTaxSaveOf(before.deductible, ratePct);
var threshold = before.threshold;
var spent = before.totalSpent;
var creditRoom = Math.max(0, threshold - credit);
var goldenCredit = Math.min(remaining, creditRoom);
var goldenDebit = remaining - goldenCredit;
var mixTotal = credit + debit;
var keepCredit = mixTotal > 0 ? Math.round(remaining * credit / mixTotal) : Math.round(remaining / 2);
if (keepCredit > remaining) keepCredit = remaining;
if (keepCredit < 0) keepCredit = 0;
var defs = [
{ key: 'golden', label: CARD_OPT.strategyLabels.golden, creditAdd: goldenCredit, debitAdd: goldenDebit },
{ key: 'allCredit', label: CARD_OPT.strategyLabels.allCredit, creditAdd: remaining, debitAdd: 0 },
{ key: 'allDebit', label: CARD_OPT.strategyLabels.allDebit, creditAdd: 0, debitAdd: remaining },
{ key: 'keepMix', label: CARD_OPT.strategyLabels.keepMix, creditAdd: keepCredit, debitAdd: remaining - keepCredit }
];
var rows = [];
var bestDeductible = before.deductible;
var goldenCalc = null;
var goldenSave = beforeSave;
for (var i = 0; i < defs.length; i++) {
var d = defs[i];
var c = cardDeductionCalc({
salary: salary, children: children, credit: credit + d.creditAdd, debit: debit + d.debitAdd,
market: market, transit: transit, culture: culture
});
var save = deductionTaxSaveOf(c.deductible, ratePct);
if (c.deductible > bestDeductible) bestDeductible = c.deductible;
if (d.key === 'golden') { goldenCalc = c; goldenSave = save; }
rows.push({
key: d.key,
label: d.label,
creditAdd: d.creditAdd,
debitAdd: d.debitAdd,
deductible: c.deductible,
extraDeductible: c.deductible - before.deductible,
taxSaveTotal: save.total,
extraTaxSave: save.total - beforeSave.total,
afterTotalSpent: c.totalSpent,
isBest: false
});
}
for (var j = 0; j < rows.length; j++) rows[j].isBest = rows[j].deductible >= bestDeductible;
var maxTotalDeductible = before.baseLimit + Math.min(before.extraCap, before.extraPool);
var capReached = before.deductible >= maxTotalDeductible;
var exceededAfter = threshold > 0 && goldenCalc.totalSpent >= threshold;
var afterShortfall = Math.max(0, threshold - goldenCalc.totalSpent);
var thresholdReachable = threshold <= 0 || spent + remaining >= threshold;
var warnings = before.warnings.slice();
if (remaining > 0 && afterShortfall > 0) {
warnings.push('남은 금액을 모두 써도 최저사용금액에 ' + comma(afterShortfall) + '원 모자라 소득공제는 0원입니다.');
}
if (threshold > 0 && credit > threshold) {
warnings.push('이미 신용카드 사용액이 최저사용금액을 넘어 추가 신용카드 사용분은 15%만 적용됩니다. 남은 금액은 체크카드·현금영수증(30%)이 유리합니다.');
}
if (remaining > 0 && capReached) {
warnings.push('이미 소득공제 한도(기본 한도 + 추가 한도)를 채워 남은 금액은 소득공제가 더 늘지 않습니다.');
}
return {
year: CARD_OPT.year,
valid: salary > 0,
salary: salary,
children: children,
credit: credit,
debit: debit,
market: market,
transit: transit,
culture: culture,
remaining: remaining,
threshold: threshold,
spentTotal: spent,
remainingToThreshold: before.remainingToThreshold,
exceeded: threshold > 0 && spent >= threshold,
spentAfter: goldenCalc.totalSpent,
exceededAfter: exceededAfter,
afterShortfall: afterShortfall,
thresholdReachable: thresholdReachable,
creditRoom: creditRoom,
goldenCreditAdd: goldenCredit,
goldenDebitAdd: goldenDebit,
goldenCreditSharePct: remaining > 0 ? goldenCredit / remaining * 100 : 0,
baseLimit: before.baseLimit,
extraCap: before.extraCap,
extraPool: before.extraPool,
maxTotalDeductible: maxTotalDeductible,
capReached: capReached,
underCultureLimit: before.underCultureLimit,
parts: before.parts,
cut: before.cut,
raw: before.raw,
baseDeduction: before.baseDeduction,
extra: before.extra,
deductibleBefore: before.deductible,
deductibleAfter: goldenCalc.deductible,
extraDeductible: goldenCalc.deductible - before.deductible,
taxSaveBefore: beforeSave,
taxSaveAfter: goldenSave,
extraTaxSave: goldenSave.total - beforeSave.total,
marginalRatePct: ratePct,
marginalRateSource: rateSource,
autoRatePct: autoRate,
rows: rows,
warnings: warnings
};
}
Calc.CARD_DEDUCTION = CARD_DEDUCTION;
Calc.cardDeductionCalc = cardDeductionCalc;
Calc.CARD_OPT = CARD_OPT;
Calc.estimatedMarginalRatePct = estimatedMarginalRatePct;
Calc.deductionTaxSaveOf = deductionTaxSaveOf;
Calc.cardDeductionOptimizeCalc = cardDeductionOptimizeCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
